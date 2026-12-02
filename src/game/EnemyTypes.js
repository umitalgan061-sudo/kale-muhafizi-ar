import * as THREE from 'three';

export const ENEMY_TYPES = {
  grunt: {
    name: 'Grunt',
    health: 30,
    speed: 2.5,
    damage: 8,
    size: 0.6,
    color: 0x8b4513,
    glowColor: 0xff6600,
    score: 50,
    spawnWeight: 50,
    behavior: 'charge',
    description: 'Hızlı ama zayıf, kaleye doğru koşar.'
  },
  tank: {
    name: 'Tank',
    health: 120,
    speed: 1.2,
    damage: 20,
    size: 1.0,
    color: 0x2f4f4f,
    glowColor: 0x00ffff,
    score: 150,
    spawnWeight: 20,
    behavior: 'charge',
    armor: 0.3,
    description: 'Yavaş ama dayanıklı, zırh ile korunur.'
  },
  runner: {
    name: 'Runner',
    health: 20,
    speed: 5.0,
    damage: 5,
    size: 0.4,
    color: 0xff4444,
    glowColor: 0xff0000,
    score: 80,
    spawnWeight: 15,
    behavior: 'dash',
    dashCooldown: 3,
    dashMultiplier: 3,
    description: 'Aniden hızlanır, yakalaması zordur.'
  },
  bomber: {
    name: 'Bomber',
    health: 40,
    speed: 1.8,
    damage: 35,
    size: 0.7,
    color: 0x8b0000,
    glowColor: 0xff3333,
    score: 120,
    spawnWeight: 10,
    behavior: 'explode',
    explodeRadius: 2.0,
    explodeDelay: 1.5,
    description: 'Kaleye yaklaştığında patlar, alan hasarı verir.'
  },
  shielder: {
    name: 'Shielder',
    health: 60,
    speed: 1.5,
    damage: 12,
    size: 0.8,
    color: 0x4169e1,
    glowColor: 0x0088ff,
    score: 100,
    spawnWeight: 10,
    behavior: 'shield',
    shieldHealth: 80,
    shieldRegen: 5,
    description: 'Önünde kalkan taşır, kalkan kırılmadan hasar almaz.'
  },
  necromancer: {
    name: 'Necromancer',
    health: 80,
    speed: 1.0,
    damage: 15,
    size: 0.9,
    color: 0x4b0082,
    glowColor: 0xaa00ff,
    score: 200,
    spawnWeight: 5,
    behavior: 'summon',
    summonInterval: 8,
    summonCount: 2,
    maxMinions: 6,
    description: 'Ölü düşmanları direltir, minyonları çağırır.'
  },
  boss_golem: {
    name: 'Stone Golem',
    health: 500,
    speed: 0.8,
    damage: 40,
    size: 2.0,
    color: 0x696969,
    glowColor: 0x888888,
    score: 1000,
    spawnWeight: 0,
    isBoss: true,
    behavior: 'boss_golem',
    phases: [
      { hpThreshold: 1.0, attacks: ['slam', 'throw'] },
      { hpThreshold: 0.6, attacks: ['slam', 'throw', 'shockwave'] },
      { hpThreshold: 0.3, attacks: ['slam', 'throw', 'shockwave', 'minions'] }
    ],
    slamCooldown: 4,
    throwCooldown: 6,
    description: 'Dev kale taşı, güçlü saldırılar ve fazları vardır.'
  },
  boss_dragon: {
    name: 'Void Dragon',
    health: 800,
    speed: 2.0,
    damage: 50,
    size: 2.5,
    color: 0x1a0033,
    glowColor: 0xcc00ff,
    score: 2000,
    spawnWeight: 0,
    isBoss: true,
    behavior: 'boss_dragon',
    flightHeight: 3,
    phases: [
      { hpThreshold: 1.0, attacks: ['breath', 'dive'] },
      { hpThreshold: 0.5, attacks: ['breath', 'dive', 'meteor'] },
      { hpThreshold: 0.2, attacks: ['breath', 'dive', 'meteor', 'clones'] }
    ],
    description: 'Uçan boss, hava ve karadan saldırır.'
  }
};

export function getEnemyType(typeName) {
  return ENEMY_TYPES[typeName] || ENEMY_TYPES.grunt;
}

export function getRandomEnemyType(wave, allowBoss = false) {
  const available = Object.entries(ENEMY_TYPES).filter(([key, type]) => {
    if (type.isBoss && !allowBoss) return false;
    if (type.minWave && wave < type.minWave) return false;
    return true;
  });
  const totalWeight = available.reduce((sum, [, t]) => sum + t.spawnWeight, 0);
  let roll = Math.random() * totalWeight;
  for (const [key, type] of available) {
    roll -= type.spawnWeight;
    if (roll <= 0) return { key, ...type };
  }
  return { key: 'grunt', ...ENEMY_TYPES.grunt };
}

export function getBossForWave(wave) {
  if (wave % 10 === 0) {
    return wave % 20 === 0 ? 'boss_dragon' : 'boss_golem';
  }
  return null;
}