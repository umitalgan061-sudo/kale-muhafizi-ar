// All status durations use simulation seconds, not wall-clock timers.
const DEFS=Object.freeze({fire:{duration:3,dps:.16},poison:{duration:4,dps:.10},
 ice:{duration:2.5,dps:0},frozen:{duration:.65,dps:0},dark:{duration:3,dps:0}});
export class ElementalStatus{
 constructor(){this.active=new Map();}
 clear(){this.active.clear();}
 has(k){return this.active.has(k);}
 get frozen(){return this.has('frozen');}
 get speedFactor(){return this.frozen?0:this.has('ice')?.55:1;}
 get attackFactor(){return this.has('dark')?.75:1;}
 get rechargeFactor(){return ((this.has('ice')||this.frozen)?.55:1)*(this.has('dark')?.75:1);}
 apply(kind,damage,region){
  if(!Object.hasOwn(DEFS,kind)||!Number.isFinite(damage)||damage<=0)return false;
  // Heat and cold counteract each other. A second cold hit briefly freezes.
  if(kind==='fire'&&(this.has('ice')||this.frozen)){this.active.delete('ice');this.active.delete('frozen');return true;}
  if(kind==='ice'&&this.has('fire')){this.active.delete('fire');return true;}
  if(kind==='ice'&&this.has('ice'))this.apply('frozen',damage,region);
  const def=DEFS[kind],old=this.active.get(kind);
  this.active.set(kind,{remaining:def.duration,power:Math.max(old?.power??0,Math.min(40,damage)),
   elapsed:old?.elapsed??0,region:region??old?.region});
  return true;
 }
 tick(dt,onDamage){
  if(!Number.isFinite(dt)||dt<=0)return;
  for(const [kind,s] of this.active){
   const elapsed=Math.min(dt,s.remaining);s.remaining-=elapsed;s.elapsed+=elapsed;
   if(DEFS[kind].dps&& (s.elapsed>=.5||s.remaining<=1e-8)){
    onDamage(s.elapsed*s.power*DEFS[kind].dps,s.region,kind);s.elapsed=0;
   }
   if(s.remaining<=1e-8)this.active.delete(kind);
  }
 }
}
export function elementalEnemyImpact(game,enemy,kind,damage,at){
 if(enemy.isDead)return;
 enemy.elemental?.apply(kind,damage);
 if(kind==='wind'||kind==='rock'){
  const v=enemy.position?.clone().sub(at).setY(0);
  if(v?.lengthSq()>1e-8)enemy.hit?.(v.normalize().multiplyScalar(kind==='wind'?1.15:.75),0);
 }
 if(kind==='lightning'){
  const others=(game.enemyManager?.enemies??[]).filter(e=>e!==enemy&&!e.isDead&&
    !['held','climbing'].includes(e.state)&&e.position.distanceTo(enemy.position)<.22)
    .sort((a,b)=>a.position.distanceToSquared(enemy.position)-b.position.distanceToSquared(enemy.position)).slice(0,2);
  for(const e of others){e.takeDamage(damage*.3);game.vfx?.burst(e.position,0xffe779,6,.4);}
 }
}
export function elementalCastleImpact(game,kind,damage,region){
 if(game.gameState!=='playing'||game.shield)return;
 game.castle?.elemental?.apply(kind,damage,region);
 if(kind==='lightning'||kind==='arcane')game.useHandPower?.(Math.min(12,damage*.6));
}
