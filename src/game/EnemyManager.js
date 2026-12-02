import * as THREE from 'three';
import { ENEMY_TYPES, getRandomEnemyType, getBossForWave } from './EnemyTypes.js';
const center=new THREE.Vector3();
const horizontal=(v)=>new THREE.Vector3(v.x,0,v.z);
export class Enemy {
  constructor(arg1, arg2, arg3) {
    // Backward compatible constructor: supports (position, game) and (game, typeData, spawnPosition)
    let game, typeData, spawnPosition;
    
    if (arg1 instanceof THREE.Vector3) {
      // Old signature: (position, game)
      spawnPosition = arg1;
      game = arg2;
      typeData = { key: 'grunt', health: 65, speed: 0.23, damage: 7, size: 1, color: 0x9c2e36, glowColor: 0xff6600, score: 50, behavior: 'charge' };
    } else {
      // New signature: (game, typeData, spawnPosition)
      game = arg1;
      typeData = arg2;
      spawnPosition = arg3;
    }
    
    this.game = game;
    this.typeData = typeData;
    this.type = typeData.key;
    this.position = spawnPosition.clone();
    this.spawn = spawnPosition.clone();
    this.state = 'climbing';
    this.climb = 0;
    this.isDead = false;
    this.holder = null;
    this.attackCooldown = 0;
    this.phase = Math.random() * Math.PI * 2;
    
    // Use type data
    this.health = typeData.health;
    this.maxHealth = typeData.health;
    this.speed = typeData.speed * (game.enemySpeedMultiplier || 1);
    this.damage = typeData.damage;
    this.size = typeData.size;
    this.color = typeData.color;
    this.glowColor = typeData.glowColor;
    this.scoreValue = typeData.score;
    this.behavior = typeData.behavior;
    this.thrownTime = 0;
    
    // Special properties
    this.armor = typeData.armor || 0;
    this.shieldHealth = typeData.shieldHealth || 0;
    this.maxShieldHealth = typeData.shieldHealth || 0;
    this.shieldRegen = typeData.shieldRegen || 0;
    this.shieldActive = this.shieldHealth > 0;
    this.dashCooldown = typeData.dashCooldown || 0;
    this.lastDash = 0;
    this.dashMultiplier = typeData.dashMultiplier || 1;
    this.dashing = false;
    this.explodeRadius = typeData.explodeRadius || 0;
    this.explodeDelay = typeData.explodeDelay || 0;
    this.exploding = false;
    this.explodeTimer = 0;
    this.summonInterval = typeData.summonInterval || 0;
    this.lastSummon = 0;
    this.summonCount = typeData.summonCount || 0;
    this.maxMinions = typeData.maxMinions || 0;
    this.minions = [];
    this.isBoss = typeData.isBoss || false;
    this.phaseIndex = 0;
    this.phases = typeData.phases || [];
    this.flightHeight = typeData.flightHeight || 0;
    this.flying = this.flightHeight > 0;
    
    this.mesh = this.createMesh();
    this.mesh.position.copy(spawnPosition);
    game.scene.add(this.mesh);
    game.physicsWorld.addBody(this);
    this.rigid.setGravityScale(0, true);
    this.collider.setSensor(true);
  }
  createMesh() {
    const group = new THREE.Group();
    const scale = this.size;
    const color = this.color;
    const material = new THREE.MeshStandardMaterial({ color, roughness: .72, metalness: .15 });
    const limb = new THREE.MeshStandardMaterial({ color: 0x3f3533, roughness: .9 });
    const add = (geo, mat, x, y, z, parent = group) => { const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh; };
    
    const bodyHeight = 0.095 * scale;
    const headY = 0.169 * scale;
    
    add(new THREE.CapsuleGeometry(0.038 * scale, 0.067 * scale, 4, 8), material, 0, bodyHeight, 0);
    add(new THREE.SphereGeometry(0.035 * scale, 10, 8), material, 0, headY, 0);
    
    const eyes = new THREE.MeshBasicMaterial({ color: this.glowColor });
    const eyeOffset = 0.013 * scale;
    add(new THREE.SphereGeometry(0.006 * scale, 6, 4), eyes, -eyeOffset, headY + 0.005 * scale, 0.03 * scale);
    add(new THREE.SphereGeometry(0.006 * scale, 6, 4), eyes, eyeOffset, headY + 0.005 * scale, 0.03 * scale);
    
    this.legs = []; this.arms = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * 0.023 * scale, 0.065 * scale, 0); group.add(leg);
      add(new THREE.CapsuleGeometry(0.013 * scale, 0.035 * scale, 3, 6), limb, 0, -0.025 * scale, 0, leg); this.legs.push(leg);
      const arm = new THREE.Group(); arm.position.set(side * 0.041 * scale, 0.128 * scale, 0); group.add(arm);
      add(new THREE.CapsuleGeometry(0.011 * scale, 0.042 * scale, 3, 6), limb, 0, -0.028 * scale, 0, arm); this.arms.push(arm);
    }
    
    if (this.armor > 0) {
      add(new THREE.BoxGeometry(0.105 * scale, 0.08 * scale, 0.065 * scale), new THREE.MeshStandardMaterial({ color: 0x77828c, metalness: .55, roughness: .4 }), 0, 0.11 * scale, 0);
    }
    
    if (this.shieldActive) {
      const shieldGeo = new THREE.SphereGeometry(0.15 * scale, 16, 12);
      const shieldMat = new THREE.MeshStandardMaterial({ color: 0x4488ff, transparent: true, opacity: 0.3, metalness: 0.5, roughness: 0.2 });
      this.shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      this.shieldMesh.position.y = 0.1 * scale;
      group.add(this.shieldMesh);
    }
    
    group.userData = { type: 'enemy', ref: this }; return group;
  }
  beforePhysics(dt) {
    if (this.isDead) return;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    
    if (this.frozen) {
      this.frozenTime -= dt;
      if (this.frozenTime <= 0) this.frozen = false;
      this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }
    
    if (this.state === 'climbing') {
      this.climb = Math.min(1, this.climb + dt / .75);
      const p = this.spawn.clone().lerp(horizontal(this.spawn).multiplyScalar(.91), this.climb);
      this.rigid.setTranslation({ x: p.x, y: p.y + .07, z: p.z }, true);
      this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (this.climb === 1) { this.state = 'walking'; this.collider.setSensor(false); this.rigid.setGravityScale(1, true); }
      return;
    }
    if (this.state === 'held') return;
    const p = this.rigid.translation();
    const dist = Math.hypot(p.x, p.z);
    
    if (this.state === 'thrown') {
      this.thrownTime += dt;
      if (this.thrownTime > 1.1 && p.y < .15 && Math.hypot(p.x, p.z) < .65) { this.state = 'walking'; }
      return;
    }
    
    // Boss behaviors
    if (this.isBoss) {
      this.handleBossBehavior(dt, p, dist);
      return;
    }
    
    const v = this.rigid.linvel();
    if (dist < .27) {
      this.state = 'attacking';
      this.rigid.setLinvel({ x: 0, y: v.y, z: 0 }, true);
      if (this.attackCooldown === 0) { this.attackCooldown = 1.4; this.game.damageCastle(this.damage); this.game.audioManager.playCastleHit(); }
    } else {
      this.state = 'walking';
      let speed = this.speed * Math.min(1.5, 1 + (this.game.currentWave - 1) * .045);
      
      // Runner dash
      if (this.behavior === 'dash' && this.dashCooldown > 0) {
        const now = performance.now() / 1000;
        if (now - this.lastDash > this.dashCooldown && Math.random() < 0.02) {
          this.dashing = true;
          this.lastDash = now;
          speed *= this.dashMultiplier;
        }
      }
      
      // Bomber explode
      if (this.behavior === 'explode' && dist < 0.5 && !this.exploding) {
        this.exploding = true;
        this.explodeTimer = this.explodeDelay;
      }
      if (this.exploding) {
        this.explodeTimer -= dt;
        if (this.explodeTimer <= 0) {
          this.explode();
          return;
        }
      }
      
      // Shield regen
      if (this.shieldActive && this.shieldHealth < this.maxShieldHealth) {
        this.shieldHealth = Math.min(this.maxShieldHealth, this.shieldHealth + this.shieldRegen * dt);
        if (this.shieldMesh) this.shieldMesh.material.opacity = 0.3 * (this.shieldHealth / this.maxShieldHealth);
      }
      
      // Necromancer summon
      if (this.behavior === 'summon') {
        const now = performance.now() / 1000;
        if (now - this.lastSummon > this.summonInterval && this.minions.length < this.maxMinions) {
          this.summonMinions();
          this.lastSummon = now;
        }
      }
      
      this.rigid.setLinvel({ x: -p.x / dist * speed, y: v.y, z: -p.z / dist * speed }, true);
    }
  }
  
  handleBossBehavior(dt, p, dist) {
    // Simplified boss AI - charge or attack based on phase
    const hpRatio = this.health / this.maxHealth;
    
    // Check phase transitions
    while (this.phaseIndex < this.phases.length && hpRatio <= this.phases[this.phaseIndex].hpThreshold) {
      this.phaseIndex++;
    }
    
    if (dist < 0.4) {
      this.state = 'attacking';
      this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (this.attackCooldown === 0) { this.attackCooldown = 2.0; this.game.damageCastle(this.damage * 1.5); this.game.audioManager.playCastleHit(); }
    } else {
      this.state = 'walking';
      const speed = this.speed * 1.2;
      this.rigid.setLinvel({ x: -p.x / dist * speed, y: 0, z: -p.z / dist * speed }, true);
    }
    
    // Boss-specific: flight
    if (this.flying && this.rigid) {
      this.rigid.setTranslation({ x: p.x, y: Math.max(p.y, this.flightHeight * 0.1), z: p.z }, true);
    }
  }
  
  explode() {
    this.game.enemyManager.explodeAt(this.position, this.explodeRadius, this.damage * 2);
    this.die();
  }
  
  summonMinions() {
    const count = Math.min(this.summonCount, this.maxMinions - this.minions.length);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const offset = new THREE.Vector3(Math.cos(angle) * 0.5, 0, Math.sin(angle) * 0.5);
      const spawnPos = this.position.clone().add(offset);
      // Use grunt type for minions
      const minionType = { key: 'grunt', ...ENEMY_TYPES.grunt };
      const minion = new Enemy(this.game, minionType, spawnPos);
      this.minions.push(minion);
      this.game.enemyManager.enemies.push(minion);
    }
  }
  update(dt) {
    if (this.isDead || !this.rigid) return;
    const p = this.rigid.translation();
    this.position.set(p.x, p.y - .07, p.z);
    this.mesh.position.copy(this.position);
    if (p.y < -.45 || Math.abs(p.x) > 2 || Math.abs(p.z) > 2) { this.die(); return; }
    
    if (this.state === 'walking' || this.state === 'attacking' || this.state === 'climbing') {
      this.mesh.rotation.set(0, Math.atan2(-p.x, -p.z), 0);
      this.phase += dt * (this.state === 'attacking' ? 9 : 13);
      this.legs.forEach((l, i) => l.rotation.x = Math.sin(this.phase + i * Math.PI) * .72);
      this.arms.forEach((l, i) => l.rotation.x = Math.sin(this.phase + i * Math.PI + Math.PI) * .65);
    } else if (this.state === 'thrown') {
      this.mesh.rotation.x += dt * 8;
      this.mesh.rotation.z += dt * 5;
    } else {
      this.mesh.rotation.set(0, 0, 0);
    }
    
    // Shield visual
    if (this.shieldMesh) {
      this.shieldMesh.rotation.y += dt * 0.5;
      this.shieldMesh.material.opacity = 0.3 * (this.shieldHealth / this.maxShieldHealth) * (0.5 + 0.5 * Math.sin(performance.now() * 0.005));
    }
    
    // Frozen visual
    if (this.frozen && !this.frozenEffect) {
      this.createFrozenEffect();
    } else if (!this.frozen && this.frozenEffect) {
      this.game.scene.remove(this.frozenEffect);
      this.frozenEffect = null;
    }
  }
  
  createFrozenEffect() {
    const geo = new THREE.SphereGeometry(this.size * 0.2, 8, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x00ffff, transparent: true, opacity: 0.4, metalness: 0.5, roughness: 0.2 });
    this.frozenEffect = new THREE.Mesh(geo, mat);
    this.frozenEffect.position.y = 0.1 * this.size;
    this.mesh.add(this.frozenEffect);
  }
  grab(id,pos){
    if(this.isDead||this.holder||this.state==='climbing')return false;
    this.holder=id;this.state='held';this.collider.setSensor(true);this.rigid.setGravityScale(0,true);this.game.audioManager.playGrabEnemy();this.moveHeld(pos);return true;
  }
  moveHeld(pos){
    if(this.isDead||this.state!=='held')return;
    this.rigid.setTranslation({x:pos.x,y:.19,z:pos.z},true);this.rigid.setLinvel({x:0,y:0,z:0},true);
  }
  release(velocity,drop=false){
    if(this.state!=='held'||this.isDead)return;
    this.holder=null;this.state='thrown';this.thrownTime=0;this.collider.setSensor(false);this.rigid.setGravityScale(1,true);
    const v=velocity.clone().clampLength(0,3.3);
    this.rigid.setLinvel({x:drop?0:v.x,y:drop?0:Math.max(1.05,v.length()*.65),z:drop?0:v.z},true);
    if(!drop)this.game.audioManager.playThrowEnemy();
  }
  hit(velocity) {
    if (this.isDead || this.state === 'held' || this.state === 'climbing' || this.frozen) return;
    this.state = 'thrown';
    this.thrownTime = 0;
    const v = velocity.clone().clampLength(0, 3);
    this.rigid.setLinvel({ x: v.x, y: .85, z: v.z }, true);
    this.takeDamage(25);
  }
  
  takeDamage(amount) {
    if (this.isDead) return;
    
    // Shield absorbs damage first
    if (this.shieldActive && this.shieldHealth > 0) {
      const absorbed = Math.min(this.shieldHealth, amount);
      this.shieldHealth -= absorbed;
      amount -= absorbed;
      if (this.shieldMesh) this.shieldMesh.material.opacity = 0.3 * (this.shieldHealth / this.maxShieldHealth);
      if (this.shieldHealth <= 0) {
        this.shieldActive = false;
        if (this.shieldMesh) { this.mesh.remove(this.shieldMesh); this.shieldMesh = null; }
      }
    }
    
    // Armor reduces remaining damage
    if (this.armor > 0 && amount > 0) {
      amount = amount * (1 - this.armor);
    }
    
    this.health -= Math.max(0, amount);
    if (this.health <= 0) this.die();
  }
  die() {
    if (this.isDead) return;
    this.isDead = true;
    this.holder = null;
    this.game.enemiesKilled++;
    this.game.addScore(this.scoreValue);
    if (this.game.onEnemyKilled) this.game.onEnemyKilled(this);
    this.game.audioManager.playEnemyDeath();
    
    // Create death VFX
    if (this.game.vfxManager) {
      this.game.vfxManager.createParticleSystem(this.position, this.glowColor, this.isBoss ? 40 : 16, 1.5);
    }
    
    // Actual removal is deferred to manager update, outside Rapier event callbacks.
  }
  cleanup(){
    this.game.physicsWorld.removeBody(this);
    if(this.mesh){this.game.scene.remove(this.mesh);const materials=new Set(),geometries=new Set();this.mesh.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.mesh=null;}
  }
}
export class EnemyManager{
  constructor(game){this.game=game;this.enemies=[];this.spawned=0;this.total=0;this.spawnTimer=0;this.bossSpawned=false;this.spawnInterval=1.2;}
  async init(){}
  startWave(wave){
    this.reset();
    // Original test expects 5 enemies for wave 1: 5 + (1-1)*3 = 5
    this.total = Math.min(70, 5 + (wave - 1) * 3);
    this.spawnInterval = Math.max(0.42, 1.45 - (wave - 1) * 0.09);
    this.game.audioManager.playWaveStart();
    this.game.uiManager.showToast('Dalga ' + wave + ' • ' + this.total + ' düşman');
  }
  beforePhysics(dt) {
    this.spawnTimer -= dt;
    
    // Check for boss wave
    if (this.spawned === this.total && this.enemies.length === 0 && !this.bossSpawned) {
      const bossType = getBossForWave(this.game.currentWave);
      if (bossType) {
        this.spawnBoss(bossType);
        return;
      }
    }
    
    if (this.spawned < this.total && this.enemies.length < 30 && this.spawnTimer <= 0) {
      const spawnPos = this.game.surfaceTracker.getRandomEdgeSpawnPosition();
      const typeData = getRandomEnemyType(this.game.currentWave, false);
      this.enemies.push(new Enemy(this.game, typeData, spawnPos));
      this.spawned++;
      this.spawnTimer = this.spawnInterval;
    }
    for (const e of this.enemies) e.beforePhysics(dt);
  }
  
  spawnBoss(bossKey) {
    const bossTypeData = ENEMY_TYPES[bossKey];
    if (!bossTypeData) return;
    
    const spawnPos = this.game.surfaceTracker.getRandomEdgeSpawnPosition();
    this.enemies.push(new Enemy(this.game, bossTypeData, spawnPos));
    this.bossSpawned = true;
    this.total++; // Count boss towards total
    this.game.uiManager.showToast('⚠️ BOSS: ' + bossTypeData.name + ' geldi!', 5000);
    this.game.audioManager.playBossSpawn();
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
  isWaveComplete() { return this.total > 0 && this.spawned >= this.total && this.enemies.length === 0; }
  
  freezeAll(duration) {
    for (const e of this.enemies) {
      e.frozen = true;
      e.frozenTime = duration;
      if (e.rigid) e.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  }
  
  meteorStrike() {
    for (const e of [...this.enemies]) {
      e.takeDamage(200);
      if (this.game.vfxManager) {
        this.game.vfxManager.createParticleSystem(e.position, 0xff4400, 30, 2.0);
      }
    }
  }
  
  explodeAt(position, radius, damage) {
    for (const e of [...this.enemies]) {
      const dist = Math.hypot(e.position.x - position.x, e.position.z - position.z);
      if (dist < radius && !e.isDead) {
        e.takeDamage(damage);
      }
    }
    if (this.game.vfxManager) {
      this.game.vfxManager.createParticleSystem(position, 0xff6600, 40, 1.5);
    }
    this.game.audioManager.playExplosion();
  }
  
  reset() {
    for (const e of this.enemies) e.cleanup();
    this.enemies = [];
    this.total = 0;
    this.spawned = 0;
    this.spawnTimer = 0;
    this.bossSpawned = false;
  }
}
