import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { sections } from './CastleRegions.js';
export const MAX_RUBBLE=24;
export const RUBBLE_LIFETIME=4;
export function rubblePlan(id){
  const s=sections[id];if(!s)return [];
  const count=id==='keep'?8:6;
  return Array.from({length:count},(_,i)=>{
    const a=i*2.399963;
    const size=.018+(i%3)*.006;
    return {x:s.x+Math.cos(a)*.025,y:.045+(i%3)*.035,z:s.z+Math.sin(a)*.025,
      size,vx:Math.cos(a)*(.12+i*.02),vy:.25+(i%3)*.1,vz:Math.sin(a)*(.12+i*.02)};
  });
}
export class CastleRubble{
  constructor(game,parent){
    this.game=game;this.parent=parent;this.items=[];
    this.geometry=new THREE.BoxGeometry(1,1,1);
    this.material=new THREE.MeshStandardMaterial({color:0x807568,roughness:.94});
  }
  collapse(id){
    const world=this.game.physicsWorld.world;
    for(const p of rubblePlan(id)){
      if(this.items.length>=MAX_RUBBLE)this.remove(this.items[0]);
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z)
        .setLinvel(p.vx,p.vy,p.vz).setAngularDamping(.8).setCcdEnabled(true));
      world.createCollider(RAPIER.ColliderDesc.cuboid(p.size/2,p.size/2,p.size/2)
        .setDensity(.25).setFriction(.8).setRestitution(.12),body);
      const mesh=new THREE.Mesh(this.geometry,this.material);
      mesh.scale.set(p.size,p.size*.8,p.size);
      mesh.position.set(p.x,p.y,p.z);
      this.parent.add(mesh);this.items.push({id,body,mesh,age:0});
    }
  }
  update(dt){
    for(const item of [...this.items]){
      item.age+=Math.max(0,dt);
      const p=item.body.translation(),q=item.body.rotation();
      if(item.age>=RUBBLE_LIFETIME||p.y<-.15||Math.abs(p.x)>1||Math.abs(p.z)>.8){this.remove(item);continue;}
      item.mesh.position.set(p.x,p.y,p.z);item.mesh.quaternion.set(q.x,q.y,q.z,q.w);
    }
  }
  remove(item){
    this.game.physicsWorld.world.removeRigidBody(item.body);this.parent.remove(item.mesh);
    this.items.splice(this.items.indexOf(item),1);
  }
  removeRegion(id){for(const item of [...this.items])if(item.id===id)this.remove(item);}
  clear(){for(const item of [...this.items])this.remove(item);}
  cleanup(){this.clear();this.geometry.dispose();this.material.dispose();}
}
