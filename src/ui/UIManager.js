import { upgrades } from '../engine/defense.js';

const el = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString('tr-TR');
function write(id, value) {
  const target = el(id);
  if (target.textContent !== String(value)) target.textContent = value;
}
function progress(id, fill, percent) {
  el(id).setAttribute('aria-valuenow', String(Math.round(percent)));
  el(fill).style.width = percent + '%';
}

export class UIManager {
  constructor(game) {
    this.game = game;
  }
  async init() {
    for (const [key, [title, description]] of Object.entries(upgrades)) {
      const button = document.createElement('button');
      button.dataset.upgrade = key;
      const heading = document.createElement('b');
      heading.textContent = title;
      button.append(heading, description);
      button.addEventListener('click', () => this.game.chooseUpgrade(key), {
        signal: this.game.events.signal,
      });
      el('choices').append(button);
    }
  }
  updateScore(n) {
    write('score-display', number(n));
  }
  updateBest(n) {
    write('best-display', number(n));
  }
  showPreparation(remaining) {
    el('wave-preparation').hidden = remaining === null;
    if (remaining !== null) write('wave-countdown', Math.ceil(remaining) + ' sn');
  }
  updateWave(n) {
    write('wave-display', n > 5 ? '∞ ' + n : n + '/5');
  }
  updateEnemyCount(n) {
    write('enemies-display', n);
  }
  updateHandPower(n, max) {
    write('hand-power-display', Math.round((n / max) * 100) + '%');
    const { barrier, cooldown } = this.game.defense;
    el('blast').disabled = cooldown > 0 || n < 25;
    write(
      'blast',
      barrier > 0
        ? 'Kalkan · ' + Math.ceil(barrier) + ' sn'
        : cooldown > 0
          ? 'Bekle · ' + Math.ceil(cooldown) + ' sn'
          : 'Şok dalgası · 25',
    );
  }
  updateCastleHealth(n, max) {
    progress('castle-health', 'castle-health-fill', (100 * n) / max);
    el('castle-health').dataset.label = 'Kale ' + Math.ceil(n);
    if(this.game.castle?.regions){const r=this.game.castle.regions;
      el('castle-health').title=Object.entries(r.hp).map(([id,h])=>id+': '+Math.ceil(h)).join(' · ');
    }
    el('castle-health-fill').style.background = n > 60 ? '#69dbac' : n > 30 ? '#ffc458' : '#ff686c';
  }
  updateBossHealth(n, max) {
    el('boss-bar').hidden = n <= 0;
    if (n > 0) progress('boss-bar', 'boss-fill', (100 * n) / max);
  }
  showCombo(chain, points) {
    write('combo', chain + '× kombo  +' + number(points));
    el('combo').classList.add('visible');
    this.game.audioManager.playCombo();
    clearTimeout(this.comboTimer);
    this.comboTimer = setTimeout(() => el('combo').classList.remove('visible'), 700);
  }
  showToast(message, type = 'info', ms = 2500) {
    const toast = el('toast-container');
    toast.textContent = message;
    toast.className = type;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (toast.textContent = ''), ms);
  }
  showWaveComplete(bonus, perfect) {
    this.showToast(
      (perfect ? 'Kusursuz dalga' : 'Dalga tamamlandı') + ' · +' + number(bonus),
      'success',
      2000,
    );
  }
  showGameOver(score, wave, stats) {
    write('final-score', number(score));
    write('final-wave', wave);
    write('final-best', number(stats.best));
    write('final-kills', stats.kills);
    write('final-combo', stats.bestCombo);
    write('final-perfect', stats.perfectWaves);
    el('record').hidden = !stats.record;
    this.updateBest(stats.best);
    this.updateBossHealth(0, 1);
    el('game-over').classList.add('visible');
  }
  clear() {
    clearTimeout(this.toastTimer);
    clearTimeout(this.comboTimer);
    el('toast-container').textContent = '';
    el('combo').classList.remove('visible');
    el('game-over').classList.remove('visible');
  }
}
