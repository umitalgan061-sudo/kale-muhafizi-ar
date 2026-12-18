import { waveBonus, repairAfterWave } from './rules.js';

export const WAVE_BREAK_SECONDS = 2.5;
export const CAMPAIGN_LENGTH = 5;
export const PREPARATION_SECONDS = 15;

export class GameEngine {
  constructor(game) {
    this.game = game;
    this.preparationSeconds = PREPARATION_SECONDS;
    this.reset();
  }
  async init() {}
  setPreparationSeconds(value) {
    if (!Number.isFinite(value)) return false;
    this.preparationSeconds = Math.max(5, Math.min(60, Math.round(value)));
    return true;
  }
  prepareWave(n) {
    if (!Number.isSafeInteger(n) || n <= 0 || this.preparation) return false;
    const g = this.game;
    this.nextWaveIn = null;
    this.reward = null;
    g.enemyManager.reset();
    g.currentWave = n;
    this.preparation = { wave: n, remaining: this.preparationSeconds };
    this.phase = 'preparation';
    g.uiManager.updateWave(n);
    g.uiManager.updateEnemyCount(0);
    g.uiManager.showPreparation?.(this.preparation.remaining);
    return true;
  }
  ready() {
    if (this.game.gameState !== 'playing' || !this.preparation) return false;
    this.startWave(this.preparation.wave);
    return true;
  }
  startWave(n) {
    const g = this.game;
    this.nextWaveIn = null;
    this.reward = null;
    this.preparation = null;
    this.phase = 'battle';
    g.uiManager.showPreparation?.(null);
    g.currentWave = n;
    this.waveStartHealth = g.castleHealth;
    g.enemyManager.startWave(n);
    g.uiManager.updateWave(n);
  }
  update(dt) {
    const g = this.game;
    if (g.gameState !== 'playing' || !Number.isFinite(dt) || dt < 0) return;
    if (this.preparation) {
      this.preparation.remaining = Math.max(0, this.preparation.remaining - dt);
      if (this.preparation.remaining <= 1e-9) this.ready();
      else g.uiManager.showPreparation?.(this.preparation.remaining);
      return;
    }
    if (this.phase !== 'battle' && this.phase !== 'reward') return;
    g.combo?.update(dt);
    if (g.enemyManager.isWaveComplete() && this.nextWaveIn === null) {
      const perfect = g.castleHealth >= this.waveStartHealth;
      const bonus = waveBonus(g.currentWave, perfect);
      this.nextWaveIn = WAVE_BREAK_SECONDS;
      this.phase = 'reward';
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
        if (!this.reward) return this.prepareWave(g.currentWave + 1);
        const { bonus, perfect } = this.reward;
        this.reward = null;
        this.nextWaveIn = null;
        this.phase = 'upgrade';
        g.offerUpgrade(bonus, perfect);
      }
    }
  }
  reset() {
    this.preparation = null;
    this.phase = 'idle';
    this.game.uiManager?.showPreparation?.(null);
    this.nextWaveIn = null;
    this.reward = null;
    this.waveStartHealth = this.game.castleHealth ?? 100;
    this.perfectWaves = 0;
  }
}
