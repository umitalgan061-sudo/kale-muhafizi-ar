import * as THREE from 'three';
import { elementalEnemyImpact,elementalCastleImpact } from './ElementalStatus.js';

const types = {
  arrow: { speed: 1.45, arc: .055, color: 0xf0d49c },
  fire: { speed: .85, arc: .04, color: 0xff652f },
  ice: { speed: 1.05, arc: .03, color: 0x8eeaff },
  arcane: { speed: .95, arc: .06, color: 0xd8a0ff },
  rock: { speed: .65, arc: .13, color: 0x918579 },
  poison: {speed:.9,arc:.05,color:0x82d75b},
  lightning:{speed:1.8,arc:.02,color:0xffe779},
  wind:{speed:1.3,arc:.05,color:0xb1e4dd},
  dark:{speed:.9,arc:.05,color:0x9354bc},
};
const MAX = 32;
// Earliest segment contact, including a segment beginning inside a volume.
export function sphereHit(a,b,c,r) {
  const d=b.clone().sub(a), m=a.clone().sub(c);
  const cc=m.lengthSq()-r*r;
  if(cc<=0) return 0;
  const aa=d.lengthSq(), bb=m.dot(d), disc=bb*bb-aa*cc;
  if(aa<1e-12||disc<0) return null;
  const t=(-bb-Math.sqrt(disc))/aa;
  return t>=0&&t<=1?t:null;
}
export function boxHit(a,b,min,max) {
  let lo=0,hi=1;
  for(const k of ['x','y','z']) {
    const d=b[k]-a[k];
    if(Math.abs(d)<1e-10) { if(a[k]<min[k]||a[k]>max[k]) return null; continue; }
    const t1=(min[k]-a[k])/d,t2=(max[k]-a[k])/d;
    lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
    if(lo>hi) return null;
  }
  return lo;
}
const CASTLE_MIN = new THREE.Vector3(-.17,0,-.13), CASTLE_MAX = new THREE.Vector3(.17,.27,.13);
const SHIELD_CENTER = new THREE.Vector3(0,0,0);
// Swept collision uses conservative table-space bounds, not triangle meshes.
// The castle damage path retains existing shield and armor reductions.
export class ProjectileManager {
  constructor(game) {
    this.game = game; this.active = []; this.pool = {};
    this.geometry = new THREE.SphereGeometry(.022, 8, 6);
    this.arrowGeometry = new THREE.ConeGeometry(.012, .095, 5);
    this.materials = Object.fromEntries(Object.entries(types).map(([key, t]) =>
      [key, new THREE.MeshBasicMaterial({color: t.color})]));
  }
  launch(kind, origin, damage, allyTarget = null) {
    if (!types[kind] || this.active.length >= MAX || this.game.gameState !== 'playing') return false;
    if (![origin?.x, origin?.y, origin?.z, damage].every(Number.isFinite) || damage <= 0) return false;
    const type = types[kind], start = new THREE.Vector3(origin.x, Math.max(0,origin.y) + .13, origin.z);
    const target = allyTarget ? new THREE.Vector3(allyTarget.x,allyTarget.y,allyTarget.z) : new THREE.Vector3(0,.12,0);
    const mesh = (this.pool[kind] ??= []).pop() ??
      new THREE.Mesh(kind === 'arrow' ? this.arrowGeometry : this.geometry, this.materials[kind]);
    mesh.position.copy(start); mesh.quaternion.identity(); mesh.visible = true;
    this.game.scene.add(mesh);
    this.active.push({kind, type, start, target, damage, mesh, age: 0,
      duration: Math.max(.12, start.distanceTo(target) / type.speed), reflected:Boolean(allyTarget)});
    return true;
  }
  // Input provides a table-plane estimate, not hand depth. Only an intentional
  // fast swipe near the projected missile can reflect it; never claim 3D sensing.
  deflect(position,velocity) {
    if(this.game.gameState!=='playing'||!position||!velocity) return false;
    if(![position.x,position.z,velocity.x,velocity.z].every(Number.isFinite))return false;
    const direction=new THREE.Vector3(velocity.x,0,velocity.z);
    if(direction.length()<1.35)return false;
    let nearest=null,best=.115;
    for(const p of this.active) {
      if(p.reflected)continue;
      const d=Math.hypot(p.mesh.position.x-position.x,p.mesh.position.z-position.z);
      if(d<best){best=d;nearest=p;}
    }
    if(!nearest)return false;
    const p=nearest;
    p.reflected=true;p.start=p.mesh.position.clone();p.age=0;p.duration=.8;
    p.target=p.start.clone().addScaledVector(direction.normalize(),p.type.speed*.8);
    p.target.y=.07;
    this.game.vfx?.burst(p.start,p.type.color,8,.45);
    return true;
  }
  contact(p,a,b) {
    if(p.reflected) {
      let best=null;
      for(const e of this.game.enemyManager?.enemies??[]) {
        if(e.isDead||['held','climbing'].includes(e.state)||!e.position)continue;
        const c=e.position.clone();c.y+=e.radius??.07;
        const t=sphereHit(a,b,c,(e.radius??.07)+.035);
        if(t!==null&&(!best||t<best.t))best={t,enemy:e};
      }
      return best;
    }
    const castle=boxHit(a,b,CASTLE_MIN,CASTLE_MAX);
    const shield=this.game.shield?sphereHit(a,b,SHIELD_CENTER,.32):null;
    if(shield!==null&&(castle===null||shield<=castle))return {t:shield,shield:true};
    return castle===null?null:{t:castle};
  }
  update(dt) {
    if (this.game.gameState !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      // Subdivide the curved path, sweeping each chord to prevent tunneling.
      let remaining=Math.min(dt,p.duration-p.age);
      while(remaining>1e-9) {
        const step=Math.min(.025,remaining);remaining-=step;p.age+=step;
        const t=Math.min(1,p.age/p.duration), a=p.mesh.position.clone();
        const b=p.start.clone().lerp(p.target,t);
        b.y+=Math.sin(t*Math.PI)*(p.reflected?.025:p.type.arc);
        const hit=this.contact(p,a,b);
        if(hit) {
          const at=a.lerp(b,hit.t);
          this.recycle(i);
          if(hit.enemy){hit.enemy.takeDamage(p.damage);elementalEnemyImpact(this.game,hit.enemy,p.kind,p.damage,at);}
          else {const region=this.game.castle?.regions.target(at);this.game.damageCastle(p.damage,region);
            if(!hit.shield)elementalCastleImpact(this.game,p.kind,p.damage,region);
            this.game.audioManager.playCastleHit();}
          this.game.vfx?.burst(at,hit.shield?0x56e4ff:p.type.color,8,.55);
          break;
        }
        p.mesh.position.copy(b);
        if(p.kind==='arrow') {
          const dir=b.clone().sub(a);
          if(dir.lengthSq()>1e-10)p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
        }
        if(t>=1-1e-9) {this.recycle(i);break;}
      }
      if(this.game.gameState!=='playing')break;
    }
  }
  recycle(i) {
    const [p] = this.active.splice(i,1);
    this.game.scene.remove(p.mesh); p.mesh.visible = false;
    (this.pool[p.kind] ??= []).push(p.mesh);
  }
  reset() { while (this.active.length) this.recycle(this.active.length - 1); }
  cleanup() {
    this.reset(); this.pool = {};
    this.geometry.dispose(); this.arrowGeometry.dispose();
    Object.values(this.materials).forEach(m=>m.dispose());
  }
}
