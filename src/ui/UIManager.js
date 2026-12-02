import * as THREE from 'three';

export class UIManager {
  constructor(gameInstance) {
    this.game = gameInstance;
    this.elements = {};
    this.toasts = [];
    this.currentSpellIndex = 0;
    this.spells = [
      { name: 'Grab', icon: '🤲', cost: 10 },
      { name: 'Punch', icon: '👊', cost: 15 },
      { name: 'Shield', icon: '🛡️', cost: 20 },
      { name: 'Throw', icon: '🎯', cost: 10 }
    ];
  }

  async init() {
    this.cacheElements();
    this.setupUI();
  }

  cacheElements() {
    this.elements = {
      loading: document.getElementById('loading'),
      cameraPrompt: document.getElementById('camera-prompt'),
      hud: document.getElementById('hud'),
      castleHealth: document.getElementById('castle-health'),
      castleHealthBar: document.getElementById('castle-health-fill'),
      score: document.getElementById('score-display'),
      wave: document.getElementById('wave-display'),
      handPower: document.getElementById('hand-power-display'),
      handPowerBar: document.getElementById('hand-power-bar'),
      enemyCount: document.getElementById('enemies-display'),
      controlsHelp: document.getElementById('controls-help'),
      gameOver: document.getElementById('game-over'),
      finalScore: document.getElementById('final-score'),
      finalWave: document.getElementById('final-wave'),
      restartBtn: document.getElementById('restart-btn'),
      menuBtn: document.getElementById('menu-btn'),
      pauseOverlay: document.getElementById('pause-overlay'),
      spellSlots: document.getElementById('spell-slots'),
      toastContainer: document.getElementById('toast-container'),
      best: document.getElementById('best-display'),
      bossBar: document.getElementById('boss-bar'),
      bossFill: document.getElementById('boss-fill'),
      combo: document.getElementById('combo'),
      record: document.getElementById('record'),
      finalBest: document.getElementById('final-best'),
      finalKills: document.getElementById('final-kills'),
      finalCombo: document.getElementById('final-combo'),
      finalPerfect: document.getElementById('final-perfect')
    };
  }

  setupUI() {
    // Create spell slots if not in HTML
    if (this.elements.spellSlots) {
      this.renderSpellSlots();
    }
  }

  renderSpellSlots() {
    this.elements.spellSlots.innerHTML = this.spells.map((spell, i) => `
      <div class="spell-slot ${i === this.currentSpellIndex ? 'active' : ''}" data-index="${i}">
        <span class="spell-icon">${spell.icon}</span>
        <span class="spell-name">${spell.name}</span>
        <span class="spell-cost">${spell.cost}</span>
      </div>
    `).join('');
  }

  selectSpell(index) {
    if (index >= 0 && index < this.spells.length) {
      this.currentSpellIndex = index;
      this.renderSpellSlots();
      this.showToast(`Seçildi: ${this.spells[index].name}`, 'info');
    }
  }

  updateScore(score) {
    if (this.elements.score) {
      this.elements.score.textContent = score.toLocaleString();
    }
  }

  updateBest(best) {
    if (this.elements.best) this.elements.best.textContent = Number(best || 0).toLocaleString();
  }

  /** Boss health bar; current<=0 hides it. */
  updateBossHealth(current, max) {
    const bar = this.elements.bossBar;
    if (!bar) return;
    if (!(current > 0)) { bar.hidden = true; return; }
    const percent = Math.max(0, Math.min(100, current / max * 100));
    bar.hidden = false;
    bar.setAttribute('aria-valuenow', String(Math.round(percent)));
    if (this.elements.bossFill) this.elements.bossFill.style.width = `${percent}%`;
  }

  showCombo(chain, points) {
    const el = this.elements.combo;
    if (!el) return;
    el.textContent = `${chain}× KOMBO +${points}`;
    el.classList.add('visible');
    this.game.audioManager?.playCombo?.();
    clearTimeout(this.comboTimer);
    this.comboTimer = setTimeout(() => el.classList.remove('visible'), 700);
  }

  updateWave(wave) {
    if (this.elements.wave) {
      this.elements.wave.textContent = wave;
    }
  }

  updateCastleHealth(current, max) {
    this.elements.castleHealth?.setAttribute('aria-valuenow',String(Math.round(current)));
    if (this.elements.castleHealthBar) {
      const percent = (current / max) * 100;
      this.elements.castleHealthBar.style.width = `${percent}%`;
      
      // Color change based on health
      if (percent > 60) {
        this.elements.castleHealthBar.style.background = 'linear-gradient(90deg, #4ade80, #22c55e)';
      } else if (percent > 30) {
        this.elements.castleHealthBar.style.background = 'linear-gradient(90deg, #fbbf24, #f59e0b)';
      } else {
        this.elements.castleHealthBar.style.background = 'linear-gradient(90deg, #f87171, #ef4444)';
      }
    }
  }

  updateHandPower(current, max) {
    if(this.elements.handPower)this.elements.handPower.textContent=Math.round(current/max*100)+'%';
    if (this.elements.handPowerBar) {
      const percent = (current / max) * 100;
      this.elements.handPowerBar.style.width = `${percent}%`;
    }
  }

  updateEnemyCount(count) {
    if (this.elements.enemyCount) {
      this.elements.enemyCount.textContent = count;
    }
  }

  showToast(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    
    if (this.elements.toastContainer) {
      this.elements.toastContainer.appendChild(toast);
      
      // Animate in
      requestAnimationFrame(() => toast.classList.add('visible'));
      
      // Remove after duration
      setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 300);
      }, duration);
    }
  }

  showPauseOverlay() {
    if (this.elements.pauseOverlay) {
      this.elements.pauseOverlay.classList.add('visible');
    }
  }

  hidePauseOverlay() {
    if (this.elements.pauseOverlay) {
      this.elements.pauseOverlay.classList.remove('visible');
    }
  }

  showGameOver(score, wave, stats = {}) {
    if (this.elements.finalScore) this.elements.finalScore.textContent = score.toLocaleString();
    if (this.elements.finalWave) this.elements.finalWave.textContent = wave;
    if (this.elements.record) this.elements.record.hidden = !stats.record;
    if (this.elements.finalBest) this.elements.finalBest.textContent = Number(stats.best ?? score).toLocaleString();
    if (this.elements.finalKills) this.elements.finalKills.textContent = String(stats.kills ?? 0);
    if (this.elements.finalCombo) this.elements.finalCombo.textContent = String(stats.bestCombo ?? 0);
    if (this.elements.finalPerfect) this.elements.finalPerfect.textContent = String(stats.perfectWaves ?? 0);
    this.updateBest(stats.best ?? score);
    this.updateBossHealth(0, 1);
    if (this.elements.gameOver) this.elements.gameOver.classList.add('visible');
  }

  showWaveComplete(bonus, perfect) {
    const extra = bonus ? ` +${bonus}` : '';
    this.showToast(perfect ? `✨ Kusursuz dalga ${this.game.currentWave}!${extra} • kale onarıldı` : `Dalga ${this.game.currentWave} tamamlandı!${extra} • kale onarıldı`, 'success');
  }

  showShieldEffect() {
    // Add shield visual to castle
    if (this.game.castle && this.game.castle.mesh) {
      this.game.castle.mesh.children.forEach(child => {
        if (child.material) {
          child.material.emissive = new THREE.Color(0x4a90d9);
          child.material.emissiveIntensity = 0.5;
        }
      });
      
      setTimeout(() => {
        this.game.castle.mesh.children.forEach(child => {
          if (child.material) {
            child.material.emissiveIntensity = 0;
          }
        });
      }, 2000);
    }
  }

  showPunchEffect(position) {
    // Create particle effect at punch position
    this.createParticles(position, 0xff6b35, 15);
  }

  createParticles(position, color, count) {
    const particles = [];
    for (let i = 0; i < count; i++) {
      const geometry = new THREE.SphereGeometry(0.02, 4, 4);
      const material = new THREE.MeshBasicMaterial({ color });
      const particle = new THREE.Mesh(geometry, material);
      
      particle.position.copy(position);
      particle.velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 2,
        (Math.random() - 0.5) * 2
      );
      particle.life = 1.0;
      
      this.game.scene.add(particle);
      particles.push(particle);
    }
    
    // Animate particles
    const animateParticles = () => {
      let alive = false;
      particles.forEach(p => {
        if (p.life > 0) {
          alive = true;
          p.position.add(p.velocity);
          p.velocity.y -= 0.02; // gravity
          p.life -= 0.02;
          p.material.opacity = p.life;
          p.scale.multiplyScalar(0.98);
        }
      });
      
      if (alive) {
        requestAnimationFrame(animateParticles);
      } else {
        particles.forEach(p => {
          p.geometry.dispose();
          p.material.dispose();
          this.game.scene.remove(p);
        });
      }
    };
    
    animateParticles();
  }

  update(deltaTime) {
    // Update any animated UI elements
  }

  cleanup() {
    clearTimeout(this.comboTimer);
    // Clear toasts
    this.toasts.forEach(t => t.remove());
    this.toasts = [];
  }
}