import * as THREE from 'three';
import {ENEMY_KINDS,enemyKind,enemyHealth,waveComposition} from '../engine/rules.js';
const KIND_COLORS={grunt:0x9c2e36,runner:0xcfa333,tank:0x5a626c,boss:0x3b1f4f};
const center=new THREE.Vector3();
const horizontal=(v)=>new THREE.Vector3(v.x,0,v.z);
export class Enemy {
  constructor(position,game,wave=1,index=0,kind=enemyKind(wave,index)){
    this.game=game;this.position=position.clone();this.spawn=position.clone();this.state='climbing';this.climb=0;
    this.isDead=false;this.holder=null;this.attackCooldown=0;this.phase=Math.random()*Math.PI*2;
    this.kind=ENEMY_KINDS[kind]?kind:'grunt';this.def=ENEMY_KINDS[this.kind];
    this.health=enemyHealth(this.kind,wave);this.maxHealth=this.health;this.speed=this.def.speed;this.damage=this.def.damage;this.thrownTime=0;
    this.radius=this.kind==='boss'?.11:.07;
    this.mesh=this.createMesh();this.mesh.position.copy(position);game.scene.add(this.mesh);
    game.physicsWorld.addBody(this);this.rigid.setGravityScale(0,true);this.collider.setSensor(true);
  }
  createMesh(){
    const group=new THREE.Group();const color=KIND_COLORS[this.kind];
    const material=new THREE.MeshStandardMaterial({color,roughness:.72,metalness:.15});
    const limb=new THREE.MeshStandardMaterial({color:0x3f3533,roughness:.9});
    const add=(geo,mat,x,y,z,parent=group)=>{const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;};
    add(new THREE.CapsuleGeometry(.038,.067,4,8),material,0,.095,0);
    add(new THREE.SphereGeometry(.035,10,8),material,0,.169,0);
    const eyes=new THREE.MeshBasicMaterial({color:0xffc16d});
    add(new THREE.SphereGeometry(.006,6,4),eyes,-.013,.174,.03);add(new THREE.SphereGeometry(.006,6,4),eyes,.013,.174,.03);
    this.legs=[];this.arms=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*.023,.065,0);group.add(leg);
      add(new THREE.CapsuleGeometry(.013,.035,3,6),limb,0,-.025,0,leg);this.legs.push(leg);
      const arm=new THREE.Group();arm.position.set(side*.041,.128,0);group.add(arm);
      add(new THREE.CapsuleGeometry(.011,.042,3,6),limb,0,-.028,0,arm);this.arms.push(arm);
    }
    if(this.kind==='tank'||this.kind==='boss')add(new THREE.BoxGeometry(.105,.08,.065),new THREE.MeshStandardMaterial({color:this.kind==='boss'?0x6b4c8a:0x77828c,metalness:.55,roughness:.4}),0,.11,0);
    if(this.kind==='boss'){const crown=new THREE.MeshStandardMaterial({color:0xf2c14e,metalness:.8,roughness:.3,emissive:0x5a3b00});for(let i=0;i<5;i++){const a=i/5*Math.PI*2;add(new THREE.ConeGeometry(.008,.024,5),crown,Math.cos(a)*.026,.212,Math.sin(a)*.026);}}
    group.scale.setScalar(this.def.scale);
    group.userData={type:'enemy',ref:this};return group;
  }
  beforePhysics(dt){
    if(this.isDead)return;this.attackCooldown=Math.max(0,this.attackCooldown-dt);
    if(this.state==='climbing'){
      this.climb=Math.min(1,this.climb+dt/.75);
      const p=this.spawn.clone().lerp(horizontal(this.spawn).multiplyScalar(.91),this.climb);
      this.rigid.setTranslation({x:p.x,y:p.y+this.radius,z:p.z},true);this.rigid.setLinvel({x:0,y:0,z:0},true);
      if(this.climb===1){this.state='walking';this.collider.setSensor(false);this.rigid.setGravityScale(1,true);}
      return;
    }
    if(this.state==='held')return;
    const p=this.rigid.translation(),dist=Math.hypot(p.x,p.z);
    if(this.state==='thrown'){
      this.thrownTime+=dt;
      if(this.thrownTime>1.1&&p.y<.15&&Math.hypot(p.x,p.z)<.65){this.state='walking';}
      return;
    }
    const v=this.rigid.linvel();
    if(dist<(this.kind==='boss'?.31:.27)){
      this.state='attacking';this.rigid.setLinvel({x:0,y:v.y,z:0},true);
      if(this.attackCooldown===0){this.attackCooldown=this.kind==='boss'?2:1.4;this.game.damageCastle(this.damage);this.game.audioManager.playCastleHit();this.game.vfx?.burst(this.position,0xb8a07a,this.kind==='boss'?18:8,.55);this.game.vfx?.shakeCastle(this.kind==='boss'?.022:.01);}
    }else{
      this.state='walking';const speed=this.speed*Math.min(1.5,1+(this.game.currentWave-1)*.045);
      this.rigid.setLinvel({x:-p.x/dist*speed,y:v.y,z:-p.z/dist*speed},true);
    }
  }
  update(dt){
    if(this.isDead||!this.rigid)return;
    const p=this.rigid.translation();this.position.set(p.x,p.y-this.radius,p.z);this.mesh.position.copy(this.position);
    if(p.y<-.45||Math.abs(p.x)>2||Math.abs(p.z)>2){this.die();return;}
    if(this.state==='walking'||this.state==='attacking'||this.state==='climbing'){
      this.mesh.rotation.set(0,Math.atan2(-p.x,-p.z),0);this.phase+=dt*(this.state==='attacking'?9:13);
      this.legs.forEach((l,i)=>l.rotation.x=Math.sin(this.phase+i*Math.PI)*.72);
      this.arms.forEach((l,i)=>l.rotation.x=Math.sin(this.phase+i*Math.PI+Math.PI)*.65);
    }else if(this.state==='thrown'){this.mesh.rotation.x+=dt*8;this.mesh.rotation.z+=dt*5;}
    else this.mesh.rotation.set(0,0,0);
  }
  grab(id,pos){
    if(this.isDead||this.holder||this.state==='climbing'||!this.def.grabbable)return false;
    this.holder=id;this.state='held';this.collider.setSensor(true);this.rigid.setGravityScale(0,true);this.game.audioManager.playGrabEnemy();this.moveHeld(pos);return true;
  }
  moveHeld(pos){
    if(this.isDead||this.state!=='held')return;
    this.rigid.setTranslation({x:pos.x,y:.12+this.radius,z:pos.z},true);this.rigid.setLinvel({x:0,y:0,z:0},true);
  }
  release(velocity,drop=false){
    if(this.state!=='held'||this.isDead)return;
    this.holder=null;this.state='thrown';this.thrownTime=0;this.collider.setSensor(false);this.rigid.setGravityScale(1,true);
    const v=velocity.clone().clampLength(0,3.3);
    this.rigid.setLinvel({x:drop?0:v.x,y:drop?0:Math.max(1.05,v.length()*.65),z:drop?0:v.z},true);
    if(!drop)this.game.audioManager.playThrowEnemy();
  }
  hit(velocity){
    if(this.isDead||this.state==='held'||this.state==='climbing')return;
    this.state='thrown';this.thrownTime=0;
    const v=velocity.clone().clampLength(0,3).multiplyScalar(this.kind==='boss'?.3:1);
    this.rigid.setLinvel({x:v.x,y:this.kind==='boss'?.35:.85,z:v.z},true);this.game.vfx?.burst(this.position,0xffb347,8,.6);this.takeDamage(25);
  }
  takeDamage(amount){if(this.isDead)return;this.health-=Math.max(0,amount);if(this.kind==='boss')this.game.uiManager?.updateBossHealth?.(Math.max(0,this.health),this.maxHealth);if(this.health<=0)this.die();}
  die(){
    if(this.isDead)return;this.isDead=true;this.holder=null;
    const multiplier=this.game.combo?.kill()??1,points=Math.round(this.def.score*multiplier);
    this.game.enemiesKilled++;this.game.addScore(points);this.game.audioManager.playEnemyDeath();
    this.game.vfx?.burst(this.position,KIND_COLORS[this.kind],this.kind==='boss'?90:18,this.kind==='boss'?1.6:1);
    if(multiplier>1)this.game.uiManager?.showCombo?.(this.game.combo.chain,points);
    if(this.kind==='boss'){this.game.uiManager?.updateBossHealth?.(0,this.maxHealth);this.game.uiManager?.showToast?.('👑 Dev yenildi! +'+points,'success');this.game.vfx?.shakeCastle(.016,.4);}
    // Actual removal is deferred to manager update, outside Rapier event callbacks.
  }
  cleanup(){
    this.game.physicsWorld.removeBody(this);
    if(this.mesh){this.game.scene.remove(this.mesh);const materials=new Set(),geometries=new Set();this.mesh.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.mesh=null;}
  }
}
export class EnemyManager{
  constructor(game){this.game=game;this.enemies=[];this.spawned=0;this.total=0;this.spawnTimer=0;}
  async init(){}
  startWave(wave){this.reset();const c=waveComposition(wave);this.total=c.total;this.spawnInterval=c.interval;this.bossWave=c.boss;this.game.audioManager.playWaveStart();this.game.uiManager.showToast('Dalga '+wave+' • '+this.total+' düşman'+(c.boss?' • 👑 Dev geliyor':''));}
  beforePhysics(dt){
    this.spawnTimer-=dt;
    if(this.spawned<this.total&&this.enemies.length<24&&this.spawnTimer<=0){
      const kind=enemyKind(this.game.currentWave,this.spawned,this.total),enemy=new Enemy(this.game.surfaceTracker.getRandomEdgeSpawnPosition(),this.game,this.game.currentWave,this.spawned,kind);
      this.enemies.push(enemy);this.spawned++;this.spawnTimer=kind==='boss'?this.spawnInterval*2:this.spawnInterval;
      if(kind==='boss'){this.game.audioManager.playBossSpawn?.();this.game.uiManager?.updateBossHealth?.(enemy.health,enemy.maxHealth);this.game.uiManager?.showToast?.('👑 Dev saldırıyor! Tutulamaz — üstüne düşman fırlat','warning',3800);}
    }
    for(const e of this.enemies)e.beforePhysics(dt);
  }
  update(dt){
    for(const e of this.enemies)e.update(dt);
    for(const e of this.enemies)if(e.isDead)e.cleanup();
    this.enemies=this.enemies.filter(e=>!e.isDead);this.game.uiManager.updateEnemyCount(this.enemies.length);
  }
  nearest(position,radius=.14){
    let found=null,best=radius;
    for(const e of this.enemies){if(e.isDead||e.holder||e.state==='climbing')continue;const d=Math.hypot(e.position.x-position.x,e.position.z-position.z);if(d<best){best=d;found=e;}}
    return found;
  }
  swipe(position,velocity){let hits=0;for(const e of this.enemies){if(Math.hypot(e.position.x-position.x,e.position.z-position.z)<.19&&!e.isDead&&e.state!=='held'&&e.state!=='climbing'){e.hit(velocity);hits++;}}return hits;}
  isWaveComplete(){return this.total>0&&this.spawned===this.total&&this.enemies.length===0;}
  reset(){for(const e of this.enemies)e.cleanup();this.enemies=[];this.total=0;this.spawned=0;this.spawnTimer=0;this.bossWave=false;this.game.uiManager?.updateBossHealth?.(0,1);}
}
