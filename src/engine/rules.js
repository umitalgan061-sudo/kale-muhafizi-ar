// Pure gameplay rules for Kale Muhafızı AR. No DOM, no Three.js, no Rapier:
// everything here is deterministic and covered by node:test.

export const BOSS_EVERY = 5;
export const COMBO_WINDOW = 2.2; // seconds between kills that keep a combo alive
export const WAVE_REPAIR = 12; // castle health restored between waves
export const MAX_HEALTH = 100;

/** Enemy archetypes. Boss cannot be grabbed: throw others into it or swipe it. */
export const ENEMY_KINDS = Object.freeze({
  grunt: Object.freeze({ health: 65, speed: 0.23, damage: 7, score: 50, scale: 1, grabbable: true }),
  runner: Object.freeze({ health: 50, speed: 0.36, damage: 6, score: 60, scale: 0.9, grabbable: true }),
  tank: Object.freeze({ health: 150, speed: 0.15, damage: 14, score: 100, scale: 1.15, grabbable: true }),
  boss: Object.freeze({ health: 420, speed: 0.11, damage: 22, score: 400, scale: 1.9, grabbable: false }),
});

export const isBossWave = (wave) => wave > 0 && wave % BOSS_EVERY === 0;

/** Number of enemies, spawn interval and whether the wave ends with a boss. */
export function waveComposition(wave) {
  const n = Math.max(1, Math.floor(wave));
  return {
    total: Math.min(70, Math.max(6 + n * 2, 2 + n * 3)),
    interval: Math.max(0.42, 1.45 - (n - 1) * 0.09) + Math.max(0, 4 - n) * 0.17,
    boss: isBossWave(n),
  };
}

/** Kind for the index-th spawn of a wave. The last spawn of a boss wave is the boss. */
export function enemyKind(wave, index, total = waveComposition(wave).total) {
  if (isBossWave(wave) && index === total - 1) return 'boss';
  if (wave >= 3 && index % 5 === 0) return 'tank';
  if (wave >= 2 && index % 3 === 0) return 'runner';
  return 'grunt';
}

/** Health a kind spawns with; later waves are tougher, bosses scale per boss wave. */
export function enemyHealth(kind, wave) {
  const base = ENEMY_KINDS[kind]?.health ?? ENEMY_KINDS.grunt.health;
  if (kind === 'boss') return Math.round(base * (1 + 0.35 * (Math.floor(wave / BOSS_EVERY) - 1)));
  return Math.round(base * (1 + Math.max(0, wave - 1) * 0.04));
}

/** Completion bonus. A wave in which the castle took no damage earns a 50% "perfect" bonus. */
export function waveBonus(wave, perfect = false) {
  const base = 100 * Math.max(1, Math.floor(wave));
  return perfect ? Math.round(base * 1.5) : base;
}

/** Score multiplier for the n-th kill in a combo chain: 1, 1, 1.25, 1.5 … capped at 3. */
export function comboMultiplier(chain) {
  return Math.min(3, 1 + Math.max(0, chain - 2) * 0.25);
}

export function repairAfterWave(health) {
  return Math.min(MAX_HEALTH, Math.max(0, health) + WAVE_REPAIR);
}

/** Combo tracker driven by game time, so it is testable and pauses with the game. */
export class ComboTracker {
  constructor() {
    this.reset();
  }
  reset() {
    this.chain = 0;
    this.timer = 0;
    this.best = 0;
  }
  /** Register a kill; returns the multiplier that applies to it. */
  kill() {
    this.chain = this.timer > 0 ? this.chain + 1 : 1;
    this.timer = COMBO_WINDOW;
    this.best = Math.max(this.best, this.chain);
    return comboMultiplier(this.chain);
  }
  update(dt) {
    if (this.timer <= 0) return;
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer === 0) this.chain = 0;
  }
}

/** Best score persisted per device. Storage can be missing or throw (private mode, iframes). */
const BEST_KEY = 'kale-muhafizi:best';
export function loadBest(storage) {
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    const v = Number(storage?.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch {
    return 0;
  }
}
export function saveBest(score, storage) {
  const previous = loadBest(storage);
  if (score <= previous) return { best: previous, record: false };
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    storage?.setItem(BEST_KEY, String(Math.floor(score)));
  } catch {
    /* not persisted, still a record this session */
  }
  return { best: Math.floor(score), record: true };
}
