export const upgrades = {
  armor: ['Sağlam surlar', 'Alınan hasarı %20 azaltır.'],
  force: ['Fırtına', 'Şok dalgasına 30 hasar ekler.'],
  energy: ['Can kaynağı', 'Enerji yenilenmesini saniyede 3 artırır.'],
  archery: ['Okçu kulesi', 'Yakındaki düşmanlara otomatik ok atar.'],
};

export class Defense {
  constructor() {
    this.levels = { armor: 0, force: 0, energy: 0, archery: 0 };
    this.towerCooldown = 0;
    this.cooldown = 0;
    this.barrier = 0;
  }
  upgrade(key) {
    if (!Object.hasOwn(this.levels, key)) return false;
    this.levels[key]++;
    return true;
  }
  get damageFactor() {
    return 0.8 ** this.levels.armor;
  }
  get recharge() {
    return 12 + 3 * this.levels.energy;
  }
  get blastDamage() {
    return 85 + 30 * this.levels.force;
  }
  tick(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.barrier = Math.max(0, this.barrier - dt);
  }
  defend(game,dt) {
    if(game.gameState!=='playing'||!this.levels.archery||!game.projectiles)return;
    this.towerCooldown=Math.max(0,this.towerCooldown-dt);
    if(this.towerCooldown>0)return;
    const target=game.enemyManager.enemies.filter(e=>!e.isDead&&['walking','attacking'].includes(e.state)&&Math.hypot(e.position.x,e.position.z)<.61)
      .sort((a,b)=>a.position.lengthSq()-b.position.lengthSq())[0];
    if(!target)return;
    const point=target.position.clone();point.y+=target.radius??.07;
    if(game.projectiles.launch('arrow',{x:target.position.x<0?-.18:.18,y:.18,z:.02},12+4*this.levels.archery,point)){
      this.towerCooldown=Math.max(.85,2.2-.25*this.levels.archery);
    }
  }
  cast(game) {
    if (game.gameState !== 'playing' || this.cooldown > 0 || game.handPower < 25) return false;
    const targets = game.enemyManager.enemies.filter(
      (e) => !e.isDead && e.state !== 'held' && e.state !== 'climbing',
    );
    if (!targets.length) return false;
    this.cooldown = 5;
    this.barrier = 2;
    game.useHandPower(25);
    for (const e of targets) {
      const direction = e.position.clone().setY(0).normalize().multiplyScalar(2.6);
      e.hit(direction, this.blastDamage);
    }
    game.audioManager.playSpellCast();
    game.vfx.burst({ x: 0, y: 0.06, z: 0 }, 0x44efff, 96, 1.4);
    return true;
  }
}
