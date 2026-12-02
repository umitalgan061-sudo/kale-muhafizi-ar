import { PowerUpManager } from '../game/PowerUpSystem.js';
import { VFXManager } from '../utils/VFXManager.js';

export class GameInitializer {
  constructor(game) {
    this.game = game;
    this.powerUpManager = new PowerUpManager(game);
    this.vfxManager = new VFXManager(game.scene);
  }

  initialize() {
    this.game.powerUpManager = this.powerUpManager;
    this.game.vfxManager = this.vfxManager;
    // Başlangıçta gerekli varlıkları yükle ve sistemi ayarla
    this.game.audioManager.loadSounds();
    this.game.castle.init();
    this.game.enemyManager.init();
    this.game.uiManager.init();
  }

  update(dt) {
    this.powerUpManager.update(dt);
    this.vfxManager.update(dt);
    this.game.castle.update(dt);
    this.game.enemyManager.update(dt);
    this.game.uiManager.update(dt);
  }

  cleanup() {
    this.powerUpManager.cleanup();
    this.vfxManager.cleanup();
  }
}