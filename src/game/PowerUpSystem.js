import * as THREE from 'three';

export const POWERUP_TYPES = {
  health: {
    name: 'Can İksiri',
    icon: '❤️',
    color: 0xff3366,
    glowColor: 0xff6699,
    duration: 0,
    description: 'Kalenin canını %25 yeniler.',
    rarity: 0.35,
    apply: (game, amount = 0.25) => {
      const maxHealth = game.castle.maxHealth;
      const heal = Math.floor(maxHealth * amount);
      game.castle.heal(heal);
      game.uiManager.showFloatingText(game.castle.mesh.position.clone().setY(3), `+${heal} CAN`, 0xff3366);
    }
  },
  shield: {
    name: 'Kalkan Büyüsü',
    icon: '🛡️',
    color: 0x4488ff,
    glowColor: 0x88ccff,
    duration: 10,
    description: '10 saniye kaleye geçici kalkan verir.',
    rarity: 0.25,
    apply: (game, duration = 10) => {
      game.castle.enableTempShield(duration);
      game.uiManager.showFloatingText(game.castle.mesh.position.clone().setY(3), 'KALKAN AKTİF!', 0x4488ff);
    }
  },
  power_surge: {
    name: 'Güç Patlaması',
    icon: '⚡',
    color: 0xffff00,
    glowColor: 0xffff88,
    duration: 8,
    description: 'El gücünü 2x yapar, düşmanları anında yok eder.',
    rarity: 0.15,
    apply: (game, duration = 8) => {
      game.handPowerMultiplier = 2.0;
      game.powerSurgeEnd = performance.now() + duration * 1000;
      game.uiManager.showFloatingText(game.castle.mesh.position.clone().setY(3), 'GÜÇ PATLAMASI!', 0xffff00);
    }
  },
  freeze: {
    name: 'Donma Büyüsü',
    icon: '❄️',
    color: 0x00ffff,
    glowColor: 0x88ffff,
    duration: 6,
    description: 'Tüm düşmanları 6 saniye dondurur.',
    rarity: 0.15,
    apply: (game, duration = 6) => {
      game.enemyManager.freezeAll(duration);
      game.uiManager.showFloatingText(game.castle.mesh.position.clone().setY(3), 'DÜŞMANLAR DONDU!', 0x00ffff);
    }
  },
  gold_rush: {
    name: 'Altın Çağı',
    icon: '💰',
    color: 0xffd700,
    glowColor: 0xffee88,
    duration: 10,
    description: '10 saniye tüm puanlar 3x.',
    rarity: 0.1,
    apply: (game, duration = 10) => {
      game.scoreMultiplier = 3.0;
      game.goldRushEnd = performance.now() + duration * 1000;
      game.uiManager.showFloatingText(game.castle.mesh.position.clone().setY(3), 'ALTIN ÇAĞI! 3X PUAN', 0xffd700);
    }
  },
  meteor: {
    name: 'Meteor Yağmuru',
    icon: '☄️',
    color: 0xff4400,
    glowColor: 0xff8844,
    duration: 0,
    description: 'Ekrandaki tüm düşmanlara büyük hasar verir.',
    rarity: 0.05,
    apply: (game) => {
      game.enemyManager.meteorStrike();
      game.uiManager.showFloatingText(game.castle.mesh.position.clone().setY(3), 'METEOR YAĞMURU!', 0xff4400);
    }
  }
};

export class PowerUpManager {
  constructor(game) {
    this.game = game;
    this.activePowerUps = new Map();
    this.spawnTimer = 0;
    this.spawnInterval = 15000;
    this.dropChance = 0.08;
  }

  update(dt) {
    const now = performance.now();

    for (const [id, powerUp] of this.activePowerUps) {
      powerUp.life -= dt;
      powerUp.mesh.position.y = Math.sin(now * 0.003 + powerUp.phase) * 0.15 + 0.5;
      powerUp.mesh.rotation.y += dt * 2;

      if (powerUp.life <= 0) {
        this.game.scene.remove(powerUp.mesh);
        this.activePowerUps.delete(id);
      }
    }

    for (const [type, data] of Object.entries(this.game.activeBuffs)) {
      if (data.endTime && now >= data.endTime) {
        this.removeBuff(type);
      }
    }

    if (this.game.gameState === 'playing') {
      this.spawnTimer += dt * 1000;
      if (this.spawnTimer >= this.spawnInterval) {
        this.spawnTimer = 0;
        if (Math.random() < this.dropChance) {
          this.spawnRandomPowerUp();
        }
      }
    }
  }

  spawnRandomPowerUp() {
    const types = Object.keys(POWERUP_TYPES);
    const totalWeight = types.reduce((sum, t) => sum + POWERUP_TYPES[t].rarity, 0);
    let roll = Math.random() * totalWeight;
    let selected = 'health';
    for (const type of types) {
      roll -= POWERUP_TYPES[type].rarity;
      if (roll <= 0) { selected = type; break; }
    }
    this.spawnPowerUp(selected, this.getRandomSpawnPosition());
  }

  spawnPowerUp(typeKey, position) {
    const type = POWERUP_TYPES[typeKey];
    if (!type) return;

    const geometry = new THREE.OctahedronGeometry(0.35, 1);
    const material = new THREE.MeshStandardMaterial({
      color: type.color,
      emissive: type.glowColor,
      emissiveIntensity: 0.6,
      metalness: 0.3,
      roughness: 0.4,
      transparent: true,
      opacity: 0.9
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.position.y = 0.5;

    const id = 'powerup_' + Math.random().toString(36).substr(2, 9);
    this.activePowerUps.set(id, {
      id,
      type: typeKey,
      mesh,
      life: 20,
      phase: Math.random() * Math.PI * 2
    });
    this.game.scene.add(mesh);

    this.createSpawnEffect(position, type.glowColor);
  }

  getRandomSpawnPosition() {
    const w = this.game.surfaceTracker.tableBounds.width / 2 * 0.7;
    const h = this.game.surfaceTracker.tableBounds.height / 2 * 0.7;
    return new THREE.Vector3(
      (Math.random() - 0.5) * w * 2,
      0.5,
      (Math.random() - 0.5) * h * 2
    );
  }

  createSpawnEffect(position, color) {
    const particles = 12;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particles * 3);
    const velocities = [];
    for (let i = 0; i < particles; i++) {
      const angle = (i / particles) * Math.PI * 2;
      const speed = 0.5 + Math.random() * 0.5;
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      velocities.push(new THREE.Vector3(Math.cos(angle) * speed, 0.5 + Math.random() * 0.5, Math.sin(angle) * speed));
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.15, transparent: true, opacity: 1 });
    const points = new THREE.Points(geometry, material);
    this.game.scene.add(points);

    let life = 1.0;
    const animate = (dt) => {
      life -= dt * 2;
      if (life <= 0) { this.game.scene.remove(points); return; }
      material.opacity = life;
      const pos = geometry.attributes.position.array;
      for (let i = 0; i < particles; i++) {
        velocities[i].y -= dt * 9.8 * 0.5;
        pos[i * 3] += velocities[i].x * dt;
        pos[i * 3 + 1] += velocities[i].y * dt;
        pos[i * 3 + 2] += velocities[i].z * dt;
      }
      geometry.attributes.position.needsUpdate = true;
      requestAnimationFrame(() => animate(0.016));
    };
    animate(0.016);
  }

  checkCollection(handPosition) {
    for (const [id, powerUp] of this.activePowerUps) {
      const dist = handPosition.distanceTo(powerUp.mesh.position);
      if (dist < 0.4) {
        this.collectPowerUp(id, powerUp);
        return true;
      }
    }
    return false;
  }

  collectPowerUp(id, powerUp) {
    const type = POWERUP_TYPES[powerUp.type];
    if (type) {
      type.apply(this.game);
      this.game.audioManager.playPowerUp(powerUp.type);
      this.game.uiManager.showPowerUpCollected(type.name, type.icon, type.color);
      this.createCollectEffect(powerUp.mesh.position, type.glowColor);
    }
    this.game.scene.remove(powerUp.mesh);
    this.activePowerUps.delete(id);
  }

  createCollectEffect(position, color) {
    const particles = 20;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particles * 3);
    const velocities = [];
    for (let i = 0; i < particles; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1 + Math.random() * 2;
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      velocities.push(new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * Math.sin(theta) * speed,
        Math.cos(phi) * speed
      ));
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.12, transparent: true, opacity: 1 });
    const points = new THREE.Points(geometry, material);
    this.game.scene.add(points);

    let life = 1.0;
    const animate = (dt) => {
      life -= dt * 3;
      if (life <= 0) { this.game.scene.remove(points); return; }
      material.opacity = life;
      material.size = 0.12 * life;
      const pos = geometry.attributes.position.array;
      for (let i = 0; i < particles; i++) {
        velocities[i].y -= dt * 3;
        pos[i * 3] += velocities[i].x * dt;
        pos[i * 3 + 1] += velocities[i].y * dt;
        pos[i * 3 + 2] += velocities[i].z * dt;
      }
      geometry.attributes.position.needsUpdate = true;
      requestAnimationFrame(() => animate(0.016));
    };
    animate(0.016);
  }

  addBuff(typeKey, duration) {
    const type = POWERUP_TYPES[typeKey];
    if (!type || type.duration === 0) return;
    const now = performance.now();
    this.game.activeBuffs[typeKey] = {
      type: typeKey,
      endTime: now + duration * 1000,
      data: type
    };
    this.game.uiManager.showBuffActive(type.name, type.icon, type.color, duration);
  }

  removeBuff(typeKey) {
    const buff = this.game.activeBuffs[typeKey];
    if (buff) {
      if (typeKey === 'power_surge') this.game.handPowerMultiplier = 1.0;
      if (typeKey === 'gold_rush') this.game.scoreMultiplier = 1.0;
      delete this.game.activeBuffs[typeKey];
      this.game.uiManager.hideBuff(typeKey);
    }
  }

  getActiveBuffs() {
    return this.game.activeBuffs;
  }

  cleanup() {
    for (const [, powerUp] of this.activePowerUps) {
      this.game.scene.remove(powerUp.mesh);
    }
    this.activePowerUps.clear();
    this.game.activeBuffs = {};
  }
}