import { waveBonus, repairAfterWave } from './rules.js';

export const WAVE_BREAK_SECONDS = 2.5;
export const CAMPAIGN_LENGTH = 5;

export class GameEngine {
  constructor(game) {
    this.game = game;
    this.reset();
  }
  async init() {}
  startWave(n) {
    const g = this.game;
    this.nextWaveIn = null;
    this.reward = null;
    g.currentWave = n;
    this.waveStartHealth = g.castleHealth;
    g.enemyManager.startWave(n);
    g.uiManager.updateWave(n);
  }
  update(dt) {
    const g = this.game;
    if (g.gameState !== 'playing') return;
    g.combo?.update(dt);
    if (g.enemyManager.isWaveComplete() && this.nextWaveIn === null) {
      const perfect = g.castleHealth >= this.waveStartHealth;
      const bonus = waveBonus(g.currentWave, perfect);
      this.nextWaveIn = WAVE_BREAK_SECONDS;
      g.addScore(bonus);
      if (perfect) this.perfectWaves++;
      g.audioManager.playWaveComplete();
      g.castle?.elemental?.clear();
      g.repairCastle?.(repairAfterWave(g.castleHealth));
      g.handPower = 100;
      if (g.currentWave === CAMPAIGN_LENGTH) return g.finish(true);
      if (g.offerUpgrade && g.currentWave < CAMPAIGN_LENGTH) this.reward = { bonus, perfect };
      g.uiManager.showWaveComplete(bonus, perfect);
      return;
    }
    if (this.nextWaveIn !== null) {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) {
        if (!this.reward) return this.startWave(g.currentWave + 1);
        const { bonus, perfect } = this.reward;
        this.reward = null;
        this.nextWaveIn = null;
        g.offerUpgrade(bonus, perfect);
      }
    }
  }
  reset() {
    this.nextWaveIn = null;
    this.reward = null;
    this.waveStartHealth = this.game.castleHealth ?? 100;
    this.perfectWaves = 0;
  }
}
