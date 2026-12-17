// The ten independent sections partition the existing 100-point health bar.
export const sections=Object.freeze({
 gate:{name:'Kapı',max:12,x:0,z:.125},
 front:{name:'Ön sur',max:10,x:0,z:.10},back:{name:'Arka sur',max:10,x:0,z:-.10},
 east:{name:'Sağ sur',max:10,x:.145,z:0},west:{name:'Sol sur',max:10,x:-.145,z:0},
 ne:{name:'Sağ ön kule',max:7,x:.143,z:.097},nw:{name:'Sol ön kule',max:7,x:-.143,z:.097},
 se:{name:'Sağ arka kule',max:7,x:.143,z:-.097},sw:{name:'Sol arka kule',max:7,x:-.143,z:-.097},
 keep:{name:'Ana kale',max:20,x:0,z:-.016},
});
const keys=Object.keys(sections);
export class CastleRegions {
 constructor(){this.reset();}
 reset(){this.hp=Object.fromEntries(keys.map(k=>[k,sections[k].max]));}
 get total(){return keys.reduce((sum,k)=>sum+this.hp[k],0);}
 ratio(k){return this.hp[k]/sections[k].max;}
 // Select a reachable face by distance and weakness; don't send a unit across
 // the entire castle to attack an unseen opposite wall.
 target(p) {
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return 'keep';
  const front=p.z>=0, right=p.x>=0;
  const candidates=[front?'front':'back',right?'east':'west',front?(right?'ne':'nw'):(right?'se':'sw')];
  if(front)candidates.push('gate');
  if(candidates.every(k=>this.hp[k]<=0))return 'keep';
  return candidates.filter(k=>this.hp[k]>0).sort((a,b)=>this.cost(a,p)-this.cost(b,p))[0];
 }
 cost(k,p){const s=sections[k];return Math.hypot(p.x-s.x,p.z-s.z)+.12*this.ratio(k)-(k==='gate'?.025:0);}
 setTotal(value,region='keep'){
  if(!Number.isFinite(value))return;
  const desired=Math.max(0,Math.min(100,value));
  let delta=desired-this.total;
  if(delta<0){
   const order=[region,'keep',...keys].filter((k,i,a)=>keys.includes(k)&&a.indexOf(k)===i);
   for(const k of order){const n=Math.min(this.hp[k],-delta);this.hp[k]-=n;delta+=n;if(delta>=-1e-9)break;}
  }else{
   for(const k of [...keys].sort((a,b)=>this.ratio(a)-this.ratio(b))){
    const n=Math.min(sections[k].max-this.hp[k],delta);this.hp[k]+=n;delta-=n;if(delta<=1e-9)break;
   }
  }
 }
}
