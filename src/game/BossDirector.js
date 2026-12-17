// All attacks use the existing windup/impact clock. Each boss rotates three
// distinct actions. No extra wave enemies or independent timers.
const action=(kind,label,power=1)=>Object.freeze({kind,label,power});
export const bossPatterns=Object.freeze({
 boss:[action('strike','Demir darbe',1.05),action('pulse','Şok dalgası',.82),action('guard','Demir zırh')],
 inferno:[action('fire','Alev topu',.9),action('burn','Kor alevi',.7),action('strike','Kor darbesi',1.1)],
 obsidian:[action('guard','Obsidyen kalkanı'),action('strike','Yıkıcı darbe',1.18),action('arcane','Obsidyen büyüsü',.8)],
 dwarf:[action('strike','Çekiç darbesi',1.12),action('pulse','Yer sarsıntısı',.9),action('guard','Çekiç savunması')],
 troll:[action('rock','Kaya fırlatma',.95),action('heal','Orman iyileşmesi'),action('strike','Trol hücumu',1.12)],
 ogre:[action('strike','Dağ darbesi',1.15),action('rock','Kaya atışı',.92),action('pulse','Ezici dalga',.9)],
 countess:[action('dark','Karanlık büyü',.9),action('rally','Birlik güçlendirme'),action('guard','Büyü kalkanı')],
});
export class BossDirector {
 constructor(id){this.pattern=bossPatterns[id]??bossPatterns.boss;this.index=0;this.phase=1;this.guard=0;this.warned=false;this.heals=0;}
 get next(){return this.pattern[this.index%this.pattern.length];}
 tick(e,dt){
  this.guard=Math.max(0,this.guard-dt);
  if(this.phase===1&&e.health<=e.maxHealth*.5){this.phase=2;e.game.uiManager?.showToast?.('Dev öfkelendi!','warning',1600);}
 }
 warn(e){if(this.warned)return;this.warned=true;e.game.uiManager?.showToast?.(this.next.label+' hazırlanıyor','warning',700);}
 interrupt(){this.warned=false;}
 attack(e){
  const a=this.next,g=e.game, damage=e.damage*a.power*(e.elemental?.attackFactor??1)*(this.phase===2?1.15:1);
  this.index++;this.warned=false;
  if(a.kind==='guard'){this.guard=1.2;g.vfx?.burst(e.position,0x75c9ff,14,.65);return;}
  if(a.kind==='heal'){if(this.heals<2){e.heal(e.maxHealth*.06);this.heals++;g.vfx?.burst(e.position,0x7ee08a,16,.7);}return;}
  if(a.kind==='rally'){
   for(const ally of g.enemyManager.enemies)if(ally!==e&&!ally.isDead&&ally.position.distanceTo(e.position)<.38)ally.rally=2;
   g.vfx?.burst(e.position,0xc69dff,18,.8);return;
  }
  if(['fire','arcane','rock','burn','dark'].includes(a.kind)&&g.projectiles){
   g.projectiles.launch(a.kind==='burn'?'fire':a.kind,e.position,damage);return;
  }
  g.damageCastle(damage,e.siegeRegion??g.castle?.regions.target(e.position));g.audioManager.playCastleHit();
  g.vfx?.burst(e.position,a.kind==='pulse'?0xe4bd7f:0xb8a07a,a.kind==='pulse'?28:18,.8);
  g.vfx?.shakeCastle(.018);
 }
}
