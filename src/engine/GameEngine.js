// GameEngine: wave flow, scoring and difficulty curve for Kale Muhafızı AR.
// Keeps gameplay rules in one place so physics/UI/input layers stay dumb.
const WAVE_BREAK_SECONDS = 2.5;
const BASE_WAVE_BONUS = 100;
const DIFFICULTY_RAMP = 0.18; // each wave is ~18% harder than the previous one

export class GameEngine {
  constructor(game) {
    this.game = game;
    this.nextWaveIn = null;
    this.waveHistory = [];
  }

  async init() {}

  startWave(n) {
    this.nextWaveIn = null;
    this.game.currentWave = n;
    this.game.enemyManager.startWave(n);
    this.game.uiManager.updateWave(n);
    this.game.audioManager.playWaveStart?.();
  }

  update(dt) {
    if (this.game.gameState !== 'playing') return;
    const em = this.game.enemyManager;
    if (em.isWaveComplete() && this.nextWaveIn === null) {
      const bonus = this.waveBonus(this.game.currentWave);
      this.nextWaveIn = WAVE_BREAK_SECONDS;
      this.game.addScore(bonus);
      this.game.audioManager.playWaveComplete();
      this.game.uiManager.showWaveComplete();
      this.waveHistory.push({ wave: this.game.currentWave, bonus, at: performance.now() });
    }
    if (this.nextWaveIn !== null) {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) this.startWave(this.game.currentWave + 1);
    }
  }

  // Wave bonus grows with wave number and a small difficulty multiplier so
  // later waves stay rewarding even though enemies get tougher.
  waveBonus(wave) {
    return Math.round(BASE_WAVE_BONUS * wave * (1 + DIFFICULTY_RAMP * (wave - 1)));
  }

  get difficultyMultiplier() {
    return 1 + DIFFICULTY_RAMP * (this.game.currentWave - 1);
  }

  reset() {
    this.nextWaveIn = null;
    this.waveHistory = [];
  }
}
