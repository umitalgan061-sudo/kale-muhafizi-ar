import * as THREE from 'three';
import { Formation, roster } from './roster.js';
import { combatProfile } from './combatProfiles.js';
import { TacticalDirector } from './TacticalDirector.js';
import { BossDirector } from './BossDirector.js';
import { ElementalStatus } from './ElementalStatus.js';
import { Warriors, period, windup } from './Warriors.js';
import { ENEMY_KINDS, enemyKind, enemyHealth, waveComposition } from '../engine/rules.js';
const KIND_COLORS = { grunt: 0x9c2e36, runner: 0xcfa333, tank: 0x5a626c, boss: 0x3b1f4f };

const horizontal = (v) => new THREE.Vector3(v.x, 0, v.z);
export class Enemy {
  constructor(position, game, wave = 1, index = 0, kind = enemyKind(wave, index), modelId = kind) {
    this.game = game;
    this.position = position.clone();
    this.spawn = position.clone();
    this.state = 'climbing';
    this.climb = 0;
    this.isDead = false;
    this.holder = null;
    this.attackCooldown = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.kind = ENEMY_KINDS[kind] ? kind : 'grunt';
    this.def = ENEMY_KINDS[this.kind];
    this.health = enemyHealth(this.kind, wave);
    this.maxHealth = this.health;
    this.speed = this.def.speed;
    this.damage = this.def.damage;
    this.thrownTime = 0;
    this.radius = this.kind === 'boss' ? 0.11 : 0.07;
    this.modelId = roster[modelId]?.role === this.kind ? modelId : this.kind;
    this.combat = combatProfile(this.modelId);
    this.health = this.maxHealth = Math.round(this.health * this.combat.health);
    this.speed *= this.combat.speed;
    this.damage *= this.combat.damage;
    this.flankSide = index % 2 ? -1 : 1;
    this.bossAI = this.kind === 'boss' ? new BossDirector(this.modelId) : null;
    this.rally = 0;
    this.elemental=new ElementalStatus();
    const assets = game.enemyManager?.warriors;
    this.warrior = assets?.create(this.modelId) ?? assets?.create(this.kind);
    this.model = this.warrior ? this.createWarrior() : this.createMesh();
    this.mesh = new THREE.Group();
    this.mesh.add(this.model);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.position.copy(position);
    game.scene.add(this.mesh);
    game.physicsWorld.addBody(this);
    this.rigid.setGravityScale(0, true);
    this.collider.setSensor(true);
  }
  createWarrior() {
    const g = new THREE.Group();
    this.warrior.root.scale.setScalar(0.248);
    this.mark = this.game.enemyManager.warriors.marker(this.kind);
    g.add(this.warrior.root, this.mark);
    g.scale.setScalar(this.def.scale);
    return g;
  }
  // Lightweight fallback for unavailable assets and headless physics.
  createMesh() {
    const group = new THREE.Group();
    const color = KIND_COLORS[this.kind];
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.15 });
    const limb = new THREE.MeshStandardMaterial({ color: 0x3f3533, roughness: 0.9 });
    const add = (geo, mat, x, y, z, parent = group) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    add(new THREE.CapsuleGeometry(0.038, 0.067, 4, 8), material, 0, 0.095, 0);
    add(new THREE.SphereGeometry(0.035, 10, 8), material, 0, 0.169, 0);
    const eyes = new THREE.MeshBasicMaterial({ color: 0xffc16d });
    add(new THREE.SphereGeometry(0.006, 6, 4), eyes, -0.013, 0.174, 0.03);
    add(new THREE.SphereGeometry(0.006, 6, 4), eyes, 0.013, 0.174, 0.03);
    this.legs = [];
    this.arms = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.023, 0.065, 0);
      group.add(leg);
      add(new THREE.CapsuleGeometry(0.013, 0.035, 3, 6), limb, 0, -0.025, 0, leg);
      this.legs.push(leg);
      const arm = new THREE.Group();
      arm.position.set(side * 0.041, 0.128, 0);
      group.add(arm);
      add(new THREE.CapsuleGeometry(0.011, 0.042, 3, 6), limb, 0, -0.028, 0, arm);
      this.arms.push(arm);
    }
    if (this.kind === 'tank' || this.kind === 'boss')
      add(
        new THREE.BoxGeometry(0.105, 0.08, 0.065),
        new THREE.MeshStandardMaterial({
          color: this.kind === 'boss' ? 0x6b4c8a : 0x77828c,
          metalness: 0.55,
          roughness: 0.4,
        }),
        0,
        0.11,
        0,
      );
    if (this.kind === 'boss') {
      const crown = new THREE.MeshStandardMaterial({
        color: 0xf2c14e,
        metalness: 0.8,
        roughness: 0.3,
        emissive: 0x5a3b00,
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(
          new THREE.ConeGeometry(0.008, 0.024, 5),
          crown,
          Math.cos(a) * 0.026,
          0.212,
          Math.sin(a) * 0.026,
        );
      }
    }
    group.scale.setScalar(this.def.scale);
    const ring = add(
      new THREE.RingGeometry(0.057, 0.068, 18),
      new THREE.MeshBasicMaterial({
        color: this.kind === 'boss' ? 0xffcd59 : 0xff6155,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
      0,
      0.006,
      0,
    );
    ring.rotation.x = -Math.PI / 2;
    const helm = new THREE.MeshStandardMaterial({
      color: this.kind === 'runner' ? 0xffa820 : 0x42394a,
      flatShading: true,
    });
    add(new THREE.SphereGeometry(0.041, 8, 4, 0, Math.PI * 2, 0, 1.45), helm, 0, 0.174, 0);
    for (const side of [-1, 1])
      add(new THREE.ConeGeometry(0.012, 0.037, 5), eyes, side * 0.032, 0.199, 0).rotation.z =
        -side * 0.45;
    group.userData = { type: 'enemy', ref: this };
    return group;
  }
  beforePhysics(dt) {
    if (this.isDead || this.game.gameState !== 'playing') return;
    this.elemental.tick(dt,(damage)=>{if(!this.isDead)this.takeDamage(damage);});
    if(this.isDead)return;
    this.rally = Math.max(0,this.rally-dt);
    this.bossAI?.tick(this,dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt*(this.elemental.frozen?0:this.elemental.has('ice')?.65:1));
    if (this.state === 'climbing') {
      this.climb = Math.min(1, this.climb + dt / 0.75);
      const p = this.spawn.clone().lerp(horizontal(this.spawn).multiplyScalar(0.91), this.climb);
      this.rigid.setTranslation({ x: p.x, y: p.y + this.radius, z: p.z }, true);
      this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (this.climb === 1) {
        this.state = 'walking';
        this.collider.setSensor(false);
        this.rigid.setGravityScale(1, true);
      }
      return;
    }
    if (this.state === 'held') return;
    const p = this.rigid.translation(),
      dist = Math.hypot(p.x, p.z);
    if (this.state === 'thrown') {
      this.thrownTime += dt;
      if (
        this.thrownTime > 1.1 &&
        p.y < 0.16 &&
        p.y > 0 &&
        Math.abs(p.x) <= (this.game.surfaceTracker?.tableBounds.width??1.5)/2 &&
        Math.abs(p.z) <= (this.game.surfaceTracker?.tableBounds.height??1)/2
      ) {
        this.state = 'walking';
      }
      return;
    }
    const v = this.rigid.linvel();
    if(this.elemental.frozen){this.rigid.setLinvel({x:0,y:v.y,z:0},true);return;}
    const ranged = this.combat.projectile && this.game.projectiles;
    const attackRange = this.combat.range;
    if (dist < attackRange) {
      if (this.state !== 'attacking')
        this.attackCooldown = Math.max(this.attackCooldown, windup(this.kind));
      this.state = 'attacking';
      if (this.attackCooldown <= windup(this.kind) && this.attackCooldown > 0) this.bossAI?.warn(this);
      this.rigid.setLinvel({ x: 0, y: v.y, z: 0 }, true);
      if (this.attackCooldown === 0) {
        this.attackCooldown = period(this.kind);
        const damage = this.damage * this.elemental.attackFactor * (this.supportDamage ?? 1) * (this.rally > 0 ? 1.1 : 1);
        if (this.bossAI) this.bossAI.attack(this);
        else if (ranged) this.game.projectiles.launch(this.combat.projectile, this.position, damage);
        else {
          this.game.damageCastle(damage,this.siegeRegion??this.game.castle?.regions.target(p));
          this.game.audioManager.playCastleHit();
          this.game.vfx?.burst(this.position, 0xb8a07a, this.kind === 'boss' ? 18 : 8, 0.55);
          this.game.vfx?.shakeCastle(this.kind === 'boss' ? 0.022 : 0.01);
        }
      }
    } else {
      this.bossAI?.interrupt();
      this.state = 'walking';
      const speed =
        this.speed * this.elemental.speedFactor * (this.supportSpeed ?? 1) * (this.rally > 0 ? 1.12 : 1) *
        (this.kind === 'runner' && Math.sin(this.phase * 0.32) > 0.7 ? 1.4 : 1) *
        Math.min(1.5, 1 + (this.game.currentWave - 1) * 0.045);
      const steer = this.steering ?? {x:-p.x/dist,z:-p.z/dist};
      this.rigid.setLinvel({ x: steer.x * speed, y: v.y, z: steer.z * speed }, true);
    }
  }
  placeModel() {
    this.mesh.position.copy(this.position);
    if (this.game.mode === 'camera') this.mesh.matrix.copy(this.game.surfaceTracker.modelCorrection);
    else this.mesh.matrix.identity();
    this.mesh.matrix.setPosition(this.position);
    this.mesh.matrixWorldNeedsUpdate = true;
  }
  update(dt) {
    if (this.isDead || !this.rigid) return;
    const p = this.rigid.translation();
    this.position.set(p.x, p.y - this.radius, p.z);
    this.placeModel();
    if (p.y < -0.45 || Math.abs(p.x) > 2 || Math.abs(p.z) > 2) {
      this.die();
      return;
    }
    const assets = this.game.enemyManager?.warriors;
    const available = assets?.models.has(this.modelId) ? this.modelId : this.kind;
    if (this.warrior?.kind !== available && assets?.models.has(available)) {
      const replacement = assets.create(available);
      if (this.warrior) {
        this.warrior.dispose();
        this.mark.material.dispose();
      } else this.releaseFallback();
      this.mesh.remove(this.model);
      this.warrior = replacement;
      this.model = this.createWarrior();
      this.mesh.add(this.model);
      this.legs = this.arms = null;
    }
    const airborne = this.state === 'held' || this.state === 'thrown';
    if (!airborne) {
      this.model.rotation.set(0, Math.atan2(-p.x, -p.z), 0);
      this.phase +=
        dt *
        (this.state === 'attacking' ? 4 : this.kind === 'runner' ? 10.8 : this.kind === 'boss' ? 3.4 : 7);
    } else if (this.state === 'thrown') {
      this.model.rotation.x += dt * 8;
      this.model.rotation.z += dt * 5;
    } else this.model.rotation.set(0, 0, 0);
    if (this.warrior) {
      this.warrior.pose(this.state, this.phase, this.attackCooldown, this.climb);
      this.mark.visible = !airborne && this.state !== 'climbing';
      this.mark.material.opacity =
        this.state === 'attacking' && this.attackCooldown <= windup(this.kind) ? 1 : 0.68;
    } else {
      this.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.phase + i * Math.PI) * 0.72));
      this.arms.forEach((l, i) => (l.rotation.x = Math.sin(this.phase + i * Math.PI + Math.PI) * 0.65));
    }
  }
  grab(id, pos) {
    if (this.isDead || this.holder || this.state === 'climbing' || !this.def.grabbable) return false;
    this.holder = id;
    this.state = 'held';
    this.collider.setSensor(true);
    this.rigid.setGravityScale(0, true);
    this.game.audioManager.playGrabEnemy();
    this.moveHeld(pos);
    return true;
  }
  moveHeld(pos) {
    if (this.isDead || this.state !== 'held') return;
    this.rigid.setTranslation({ x: pos.x, y: 0.12 + this.radius, z: pos.z }, true);
    this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }
  release(velocity, drop = false) {
    if (this.state !== 'held' || this.isDead) return;
    this.holder = null;
    this.state = 'thrown';
    this.thrownTime = 0;
    this.collider.setSensor(false);
    this.rigid.setGravityScale(1, true);
    const v = velocity.clone().clampLength(0, 3.3);
    this.rigid.setLinvel(
      { x: drop ? 0 : v.x, y: drop ? 0 : Math.max(1.05, v.length() * 0.65), z: drop ? 0 : v.z },
      true,
    );
    if (!drop) this.game.audioManager.playThrowEnemy();
  }
  hit(velocity, damage = 25) {
    if (this.isDead || this.state === 'held' || this.state === 'climbing') return;
    this.state = 'thrown';
    this.bossAI?.interrupt();
    this.thrownTime = 0;
    const v = velocity
      .clone()
      .clampLength(0, 3)
      .multiplyScalar((this.kind === 'boss' ? 0.3 : 1) / this.combat.mass);
    this.rigid.setLinvel({ x: v.x, y: this.kind === 'boss' ? 0.35 : 0.85, z: v.z }, true);
    this.game.vfx?.burst(this.position, 0xffb347, 8, 0.6);
    this.takeDamage(damage);
  }
  heal(amount) {
    if (this.isDead || !Number.isFinite(amount) || amount <= 0) return;
    this.health = Math.min(this.maxHealth,this.health+amount);
    if(this.kind==='boss')this.game.uiManager?.updateBossHealth?.(this.health,this.maxHealth);
  }
  takeDamage(amount) {
    if (this.isDead || !Number.isFinite(amount)) return;
    this.health -= Math.max(0, amount) * (1 - Math.min(.5,this.combat.armor+(this.supportArmor??0)+(this.bossAI?.guard>0?.25:0)));
    if (this.kind === 'boss')
      this.game.uiManager?.updateBossHealth?.(Math.max(0, this.health), this.maxHealth);
    if (this.health <= 0) this.die();
  }
  die() {
    if (this.isDead) return;
    this.isDead = true;
    this.holder = null;
    const multiplier = this.game.combo?.kill() ?? 1,
      points = Math.round(this.def.score * multiplier);
    this.game.enemiesKilled++;
    this.game.addScore(points);
    this.game.audioManager.playEnemyDeath();
    this.game.vfx?.burst(
      this.position,
      KIND_COLORS[this.kind],
      this.kind === 'boss' ? 90 : 18,
      this.kind === 'boss' ? 1.6 : 1,
    );
    if (multiplier > 1) this.game.uiManager?.showCombo?.(this.game.combo.chain, points);
    if (this.kind === 'boss') {
      this.game.uiManager?.updateBossHealth?.(0, this.maxHealth);
      this.game.uiManager?.showToast?.('Dev yenildi! +' + points, 'success');
      this.game.vfx?.shakeCastle(0.016, 0.4);
    }
    // Actual removal is deferred to manager update, outside Rapier event callbacks.
  }
  releaseFallback() {
    const materials = new Set(),
      geometries = new Set();
    this.model.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }
  cleanup() {
    this.game.physicsWorld.removeBody(this);
    if (this.mesh) {
      this.game.scene.remove(this.mesh);
      if (this.warrior) {
        this.warrior.dispose();
        this.mark.material.dispose();
        this.mesh = null;
        return;
      }
      this.releaseFallback();
      this.mesh = null;
    }
  }
}
export class EnemyManager {
  constructor(game) {
    this.game = game;
    this.enemies = [];
    this.spawned = 0;
    this.total = 0;
    this.spawnTimer = 0;
    this.formation = new Formation();
    this.tactics = new TacticalDirector(game);
    this.lineup = [];
  }
  async init() {
    // Several models may finish loading between two animation frames.
    // Keep each one until its temporary stand-in can be swapped out.
    this.warriors = new Warriors((id) =>
      this.enemies.some((e) => !e.isDead && e.modelId === id && e.warrior?.kind !== id),
    );
    const loaded = this.warriors.prepare();
    // Don't block access to the camera or a practice game on slow connections.
    let timer;
    await Promise.race([
      loaded,
      new Promise((resolve) => {
        timer = setTimeout(resolve, 6000);
      }),
    ]);
    clearTimeout(timer);
  }
  prepareNext() {
    // Keep player choices ready while they wait for their first eligible wave.
    const next = this.lineup.slice(this.spawned, this.spawned + 3);
    const boss = this.lineup.at(-1);
    if (roster[boss]?.role === 'boss' && this.spawned < this.lineup.length) next.push(boss);
    this.warriors?.anticipate([...new Set([...next, ...Object.values(this.formation.selected)])]);
  }
  startWave(wave) {
    this.reset();
    this.lineup = this.formation.wave(wave);
    this.prepareNext();
    const c = waveComposition(wave);
    this.total = c.total;
    this.spawnInterval = c.interval;
    this.bossWave = c.boss;
    this.game.audioManager.playWaveStart();
    this.game.uiManager.showToast(
      'Dalga ' + wave + ' · ' + this.total + ' düşman' + (c.boss ? ' · Dev geliyor' : ''),
      'info',
      1400,
    );
  }
  beforePhysics(dt) {
    if(this.game.gameState!=='playing')return;
    this.spawnTimer -= dt;
    if (this.spawned < this.total && this.enemies.length < 24 && this.spawnTimer <= 0) {
      const kind = enemyKind(this.game.currentWave, this.spawned, this.total),
        enemy = new Enemy(
          this.game.surfaceTracker.getRandomEdgeSpawnPosition(),
          this.game,
          this.game.currentWave,
          this.spawned,
          kind,
          this.lineup[this.spawned],
        );
      this.enemies.push(enemy);
      this.spawned++;
      this.prepareNext();
      this.spawnTimer = kind === 'boss' ? this.spawnInterval * 2 : this.spawnInterval;
      if (kind === 'boss') {
        this.game.audioManager.playBossSpawn?.();
        this.game.uiManager?.updateBossHealth?.(enemy.health, enemy.maxHealth);
        this.game.uiManager?.showToast?.(
          roster[enemy.modelId].name + ' saldırıyor! Üzerine dokun veya asker fırlat.',
          'warning',
          3800,
        );
      }
    }
    this.tactics.update(dt,this.enemies);
    for (const e of this.enemies) e.beforePhysics(dt);
  }
  update(dt) {
    for (const e of this.enemies) e.update(dt);
    for (const e of this.enemies) if (e.isDead) e.cleanup();
    this.enemies = this.enemies.filter((e) => !e.isDead);
    this.game.uiManager.updateEnemyCount(this.total - this.spawned + this.enemies.length);
  }
  nearest(position, radius = 0.14) {
    let found = null,
      best = radius;
    for (const e of this.enemies) {
      if (e.isDead || e.holder || e.state === 'climbing') continue;
      const d = this.game.surfaceTracker.hitDistance(e, position);
      if (d < best) {
        best = d;
        found = e;
      }
    }
    return found;
  }
  swipe(position, velocity) {
    let hits = 0;
    for (const e of this.enemies) {
      if (
        this.game.surfaceTracker.hitDistance(e, position) < 0.19 &&
        !e.isDead &&
        e.state !== 'held' &&
        e.state !== 'climbing'
      ) {
        e.hit(velocity);
        hits++;
      }
    }
    return hits;
  }
  isWaveComplete() {
    return this.total > 0 && this.spawned === this.total && this.enemies.length === 0 &&
      !this.game.projectiles?.active.length;
  }
  reset() {
    this.game.projectiles?.reset();
    this.tactics.reset();
    this.lineup = [];
    this.warriors?.anticipate([]);
    for (const e of this.enemies) e.cleanup();
    this.enemies = [];
    this.total = 0;
    this.spawned = 0;
    this.spawnTimer = 0;
    this.bossWave = false;
    this.game.uiManager?.updateBossHealth?.(0, 1);
  }
}
