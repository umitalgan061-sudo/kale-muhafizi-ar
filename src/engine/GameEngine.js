import {waveBonus,repairAfterWave} from './rules.js';
export const WAVE_BREAK_SECONDS=2.5;
export class GameEngine{
  constructor(game){this.game=game;this.nextWaveIn=null;this.waveStartHealth=100;this.perfectWaves=0;}
  async init(){}
  startWave(n){
    this.nextWaveIn=null;this.game.currentWave=n;this.waveStartHealth=this.game.castleHealth;
    this.game.enemyManager.startWave(n);this.game.uiManager.updateWave(n);
  }
  update(dt){
    if(this.game.gameState!=='playing')return;
    this.game.combo?.update(dt);
    if(this.game.enemyManager.isWaveComplete()&&this.nextWaveIn===null){
      const perfect=this.game.castleHealth>=this.waveStartHealth,bonus=waveBonus(this.game.currentWave,perfect);
      this.nextWaveIn=WAVE_BREAK_SECONDS;this.game.addScore(bonus);if(perfect)this.perfectWaves++;
      this.game.audioManager.playWaveComplete();this.game.uiManager.showWaveComplete(bonus,perfect);
      this.game.repairCastle?.(repairAfterWave(this.game.castleHealth));
    }
    if(this.nextWaveIn!==null){this.nextWaveIn-=dt;if(this.nextWaveIn<=0)this.startWave(this.game.currentWave+1);}
  }
  reset(){this.nextWaveIn=null;this.waveStartHealth=this.game.castleHealth??100;this.perfectWaves=0;}
}
