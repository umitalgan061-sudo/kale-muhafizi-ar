import { sections } from './CastleRegions.js';
// Bounded local tactics; decisions are made from a snapshot of live actors.
// No hidden player input or wall-clock timers. Original basic infantry is
// kept direct for the opening tutorial and regression compatibility.
const groups = {
  flank: ['runner','ninja','shadow','hunter','corsair','ronin','desert','wolf'],
  spear: ['han','maasai','watch','sparta','sakura'],
  guard: ['tank','azure','plume','legion','raj'],
  command: ['ember','north','janissary'],
  healer: ['shaman','sage'],
  ranged: ['greenwood','bonebow','stalker','sylvan','frost','apprentice'],
  assault: ['nile','persia','jade','fjord','arena','shogun','zulu'],
};
export const tacticFor = id => Object.keys(groups).find(k=>groups[k].includes(id)) ?? 'direct';
const names={flank:'Yan saldırı',spear:'Mızrak hattı',guard:'Koruma hattı',command:'Birlik desteği',healer:'Yakındaki yaralıları iyileştirir',ranged:'Mesafeli saldırı',assault:'Hücum',direct:'Doğrudan saldırı'};
export const tacticLabel=id=>names[tacticFor(id)];
const active=e=>!e.isDead&&['walking','attacking'].includes(e.state)&&e.rigid;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class TacticalDirector {
 constructor(game){this.game=game;this.timer=0;}
 update(dt,enemies) {
  if(this.game.gameState!=='playing'||!Number.isFinite(dt)||dt<=0)return;
  this.timer-=dt;if(this.timer>0)return;
  this.timer=.18;
  const actors=enemies.filter(active).map(e=>({e,p:e.rigid.translation()}));
  for(const {e} of actors){e.supportArmor=0;e.supportSpeed=1;e.supportDamage=1;}
  for(const {e,p} of actors){
   const tactic=tacticFor(e.modelId);
   e.supportCooldown=Math.max(0,(e.supportCooldown??0)-.18);
   const nearby=actors.filter(a=>a.e!==e&&gap(a.p,p)<.25);
   if(tactic==='guard')for(const a of nearby)a.e.supportArmor=Math.max(a.e.supportArmor,.12);
   if(tactic==='command')for(const a of nearby){a.e.supportSpeed=1.12;a.e.supportDamage=1.08;}
   if(tactic==='healer'&&e.supportCooldown===0){
    const injured=nearby.filter(a=>a.e.health<a.e.maxHealth&&!a.e.isDead)
      .sort((a,b)=>a.e.health/a.e.maxHealth-b.e.health/b.e.maxHealth)[0]?.e;
    if(injured){injured.heal(8);e.supportCooldown=3.2;this.game.vfx?.burst(injured.position,0x7ee08a,7,.45);}
   }
  }
  for(const {e,p} of actors){
   const dist=Math.hypot(p.x,p.z), tactic=tacticFor(e.modelId);
   let x=dist>1e-6?-p.x/dist:0,z=dist>1e-6?-p.z/dist:0;
   if(this.game.castle?.regions){
    e.siegeRegion=this.game.castle.regions.target(p);
    const goal=sections[e.siegeRegion];
    if(tactic!=='direct'&&dist>e.combat.range+.04){
      const dx=goal.x-p.x,dz=goal.z-p.z,len=Math.hypot(dx,dz);
      if(len>1e-6){x=dx/len;z=dz/len;}
    }
   }
   if(tactic==='flank'&&dist>e.combat.range+.07){
    const side=e.flankSide??1, turn=.48*side;
    [x,z]=[x-z*turn,z+x*turn];
   }
   if(tactic!=='direct'&&dist>e.combat.range){
    for(const a of actors){if(a.e===e)continue;const dx=p.x-a.p.x,dz=p.z-a.p.z,d=Math.hypot(dx,dz);
     if(d>1e-5&&d<.18){const w=(.18-d)/.18*.8;x+=dx/d*w;z+=dz/d*w;}
    }
   }
   // Steer away from edges; no movement is commanded outside the board.
   if(Math.abs(p.x)>.65)x-=Math.sign(p.x)*.6;
   if(Math.abs(p.z)>.41)z-=Math.sign(p.z)*.6;
   const len=Math.hypot(x,z);
   e.steering=len>1e-6?{x:x/len || 0,z:z/len || 0}:null;
  }
 }
 reset(){this.timer=0;}
}
