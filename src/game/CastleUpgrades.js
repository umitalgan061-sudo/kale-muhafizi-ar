import * as THREE from 'three';

export const UPGRADE_TREE = {
  defense: {
    name: 'Savunma',
    icon: '🏰',
    color: 0x4488ff,
    upgrades: {
      reinforced_walls: {
        name: 'Takviye Duvarlar',
        description: 'Kale max canı +50%',
        icon: '🧱',
        maxLevel: 5,
        baseCost: 500,
        costMultiplier: 1.8,
        effect: (level) => ({ maxHealthMultiplier: 1 + level * 0.5 })
      },
      auto_repair: {
        name: 'Oto Onarım',
        description: 'Saniyede %1 can yeniden kazanır',
        icon: '🔧',
        maxLevel: 3,
        baseCost: 800,
        costMultiplier: 2.0,
        effect: (level) => ({ regenPerSecond: level * 0.01 })
      },
      thorns: {
        name: 'Dikenli Duvarlar',
        description: 'Dokunan düşmanlar hasar alır',
        icon: '🌵',
        maxLevel: 3,
        baseCost: 1200,
        costMultiplier: 2.2,
        effect: (level) => ({ thornDamage: level * 15 })
      },
      force_field: {
        name: 'Kuvvet Alanı',
        description: 'Kalkan süresi +50%, soğuma -20%',
        icon: '🔮',
        maxLevel: 2,
        baseCost: 2000,
        costMultiplier: 2.5,
        effect: (level) => ({ shieldDurationMultiplier: 1 + level * 0.5, shieldCooldownReduction: level * 0.2 })
      }
    }
  },
  offense: {
    name: 'Hücum',
    icon: '⚔️',
    color: 0xff4444,
    upgrades: {
      power_gloves: {
        name: 'Güç Eldivenleri',
        description: 'El gücü hasarı +25%',
        icon: '🥊',
        maxLevel: 5,
        baseCost: 400,
        costMultiplier: 1.7,
        effect: (level) => ({ handDamageMultiplier: 1 + level * 0.25 })
      },
      critical_strike: {
        name: 'Kritik Vuruş',
        description: '%10 şansla 3x hasar',
        icon: '💥',
        maxLevel: 3,
        baseCost: 1000,
        costMultiplier: 2.0,
        effect: (level) => ({ critChance: level * 0.1, critMultiplier: 3 })
      },
      shockwave: {
        name: 'Şok Dalgası',
        description: 'Yere vurma alanı hasarı +50%',
        icon: '🌊',
        maxLevel: 3,
        baseCost: 1500,
        costMultiplier: 2.2,
        effect: (level) => ({ shockwaveRadius: 1.5 + level * 0.5, shockwaveDamage: 20 + level * 15 })
      },
      meteor_call: {
        name: 'Meteor Çağrısı',
        description: 'Dalga bitiminde meteor yağmuru',
        icon: '☄️',
        maxLevel: 1,
        baseCost: 3000,
        costMultiplier: 1,
        effect: (level) => ({ meteorOnWaveComplete: true })
      }
    }
  },
  utility: {
    name: 'Yardımcı',
    icon: '✨',
    color: 0x8844ff,
    upgrades: {
      gold_magnet: {
        name: 'Altın Mıknatısı',
        description: 'Puan kazancı +20%',
        icon: '🧲',
        maxLevel: 5,
        baseCost: 600,
        costMultiplier: 1.6,
        effect: (level) => ({ scoreMultiplier: 1 + level * 0.2 })
      },
      power_efficiency: {
        name: 'Güç Verimliliği',
        description: 'El gücü tüketimi -15%',
        icon: '🔋',
        maxLevel: 4,
        baseCost: 700,
        costMultiplier: 1.8,
        effect: (level) => ({ powerCostReduction: level * 0.15 })
      },
      lucky_charm: {
        name: 'Şanslı Çarmık',
        description: 'Power-up düşme şansı +50%',
        icon: '🍀',
        maxLevel: 3,
        baseCost: 1000,
        costMultiplier: 2.0,
        effect: (level) => ({ powerUpDropChanceMultiplier: 1 + level * 0.5 })
      },
      time_dilation: {
        name: 'Zaman Genişletme',
        description: 'Düşman hızı -10%, reakiyon süresi +',
        icon: '⏳',
        maxLevel: 2,
        baseCost: 2500,
        costMultiplier: 2.5,
        effect: (level) => ({ enemySpeedReduction: level * 0.1 })
      }
    }
  }
};

export class CastleUpgradeManager {
  constructor(game) {
    this.game = game;
    this.upgrades = {};
    this.totalSpent = 0;
    this.initUpgrades();
  }

  initUpgrades() {
    for (const [categoryKey, category] of Object.entries(UPGRADE_TREE)) {
      for (const [upgradeKey, upgrade] of Object.entries(category.upgrades)) {
        this.upgrades[upgradeKey] = {
          ...upgrade,
          category: categoryKey,
          level: 0,
          getCost: () => Math.floor(upgrade.baseCost * Math.pow(upgrade.costMultiplier, this.upgrades[upgradeKey].level))
        };
      }
    }
  }

  canAfford(upgradeKey) {
    const upgrade = this.upgrades[upgradeKey];
    if (!upgrade || upgrade.level >= upgrade.maxLevel) return false;
    return this.game.currency >= upgrade.getCost();
  }

  purchase(upgradeKey) {
    const upgrade = this.upgrades[upgradeKey];
    if (!this.canAfford(upgradeKey)) return false;

    const cost = upgrade.getCost();
    this.game.currency -= cost;
    this.totalSpent += cost;
    upgrade.level++;

    this.applyUpgradeEffects(upgradeKey);
    this.game.audioManager.playUpgrade();
    this.game.uiManager.showUpgradePurchased(upgrade.name, upgrade.icon, upgrade.level);
    this.game.uiManager.updateCurrency(this.game.currency);

    return true;
  }

  applyUpgradeEffects(upgradeKey) {
    const upgrade = this.upgrades[upgradeKey];
    const effects = upgrade.effect(upgrade.level);

    switch (upgradeKey) {
      case 'reinforced_walls':
        this.game.castle.maxHealth = Math.floor(100 * effects.maxHealthMultiplier);
        this.game.castle.health = Math.min(this.game.castle.health, this.game.castle.maxHealth);
        break;
      case 'auto_repair':
        this.game.castle.regenPerSecond = effects.regenPerSecond;
        break;
      case 'thorns':
        this.game.castle.thornDamage = effects.thornDamage;
        break;
      case 'force_field':
        this.game.castle.shieldDurationMultiplier = effects.shieldDurationMultiplier;
        this.game.castle.shieldCooldownReduction = effects.shieldCooldownReduction;
        break;
      case 'power_gloves':
        this.game.handDamageMultiplier = effects.handDamageMultiplier;
        break;
      case 'critical_strike':
        this.game.critChance = effects.critChance;
        this.game.critMultiplier = effects.critMultiplier;
        break;
      case 'shockwave':
        this.game.shockwaveRadius = effects.shockwaveRadius;
        this.game.shockwaveDamage = effects.shockwaveDamage;
        break;
      case 'meteor_call':
        this.game.meteorOnWaveComplete = effects.meteorOnWaveComplete;
        break;
      case 'gold_magnet':
        this.game.scoreMultiplier = effects.scoreMultiplier;
        break;
      case 'power_efficiency':
        this.game.powerCostReduction = effects.powerCostReduction;
        break;
      case 'lucky_charm':
        this.game.powerUpDropChanceMultiplier = effects.powerUpDropChanceMultiplier;
        break;
      case 'time_dilation':
        this.game.enemySpeedMultiplier = 1 - effects.enemySpeedReduction;
        break;
    }
  }

  getUpgradeInfo(upgradeKey) {
    const upgrade = this.upgrades[upgradeKey];
    if (!upgrade) return null;
    return {
      ...upgrade,
      currentCost: upgrade.getCost(),
      isMaxed: upgrade.level >= upgrade.maxLevel,
      canAfford: this.canAfford(upgradeKey)
    };
  }

  getCategoryUpgrades(categoryKey) {
    return Object.entries(this.upgrades)
      .filter(([key, u]) => u.category === categoryKey)
      .map(([key, u]) => ({ key, ...this.getUpgradeInfo(key) }));
  }

  getAllUpgrades() {
    return Object.entries(this.upgrades).map(([key, u]) => ({ key, ...this.getUpgradeInfo(key) }));
  }

  getTotalSpent() {
    return this.totalSpent;
  }

  reset() {
    for (const key of Object.keys(this.upgrades)) {
      this.upgrades[key].level = 0;
    }
    this.totalSpent = 0;
    this.game.castle.maxHealth = 100;
    this.game.castle.health = 100;
    this.game.castle.regenPerSecond = 0;
    this.game.castle.thornDamage = 0;
    this.game.castle.shieldDurationMultiplier = 1;
    this.game.castle.shieldCooldownReduction = 0;
    this.game.handDamageMultiplier = 1;
    this.game.critChance = 0;
    this.game.critMultiplier = 1;
    this.game.shockwaveRadius = 1.5;
    this.game.shockwaveDamage = 20;
    this.game.meteorOnWaveComplete = false;
    this.game.scoreMultiplier = 1;
    this.game.powerCostReduction = 0;
    this.game.powerUpDropChanceMultiplier = 1;
    this.game.enemySpeedMultiplier = 1;
  }

  loadState(state) {
    if (!state) return;
    this.totalSpent = state.totalSpent || 0;
    for (const [key, data] of Object.entries(state.upgrades || {})) {
      if (this.upgrades[key]) {
        this.upgrades[key].level = data.level || 0;
        for (let i = 0; i < this.upgrades[key].level; i++) {
          this.applyUpgradeEffects(key);
        }
      }
    }
  }

  saveState() {
    const upgrades = {};
    for (const [key, u] of Object.entries(this.upgrades)) {
      if (u.level > 0) upgrades[key] = { level: u.level };
    }
    return { upgrades, totalSpent: this.totalSpent };
  }
}