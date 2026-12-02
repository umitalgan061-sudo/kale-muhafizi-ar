/**
 * Central event bus for decoupled communication between game systems.
 * Supports typed events, priorities, and one-time listeners.
 */
export class EventBus {
  constructor() {
    this.listeners = new Map();
    this.onceListeners = new Map();
    this.eventHistory = [];
    this.maxHistory = 100;
  }

  /**
   * Subscribe to an event type.
   * @param {string} type - Event type identifier
   * @param {Function} callback - Handler function
   * @param {Object} options - { priority: number, context: any }
   * @returns {Function} Unsubscribe function
   */
  on(type, callback, options = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    const listener = { callback, priority: options.priority ?? 0, context: options.context };
    this.listeners.get(type).push(listener);
    this.listeners.get(type).sort((a, b) => b.priority - a.priority);
    return () => this.off(type, callback);
  }

  /** Subscribe once, auto-unsubscribe after first fire. */
  once(type, callback, options = {}) {
    const unsubscribe = this.on(type, (...args) => {
      unsubscribe();
      callback(...args);
    }, options);
    return unsubscribe;
  }

  /** Unsubscribe a specific callback. */
  off(type, callback) {
    const list = this.listeners.get(type);
    if (!list) return;
    const idx = list.findIndex(l => l.callback === callback);
    if (idx >= 0) list.splice(idx, 1);
  }

  /** Emit an event to all listeners. */
  emit(type, payload) {
    const list = this.listeners.get(type);
    if (!list) return;
    for (const { callback, context } of list) {
      try {
        callback.call(context, payload);
      } catch (e) {
        console.error(`EventBus error in "${type}":`, e);
      }
    }
    this.eventHistory.push({ type, payload, time: performance.now() });
    if (this.eventHistory.length > this.maxHistory) this.eventHistory.shift();
  }

  /** Get recent event history for debugging. */
  getHistory(type = null, limit = 50) {
    let events = this.eventHistory;
    if (type) events = events.filter(e => e.type === type);
    return events.slice(-limit);
  }

  /** Clear all listeners. */
  clear() {
    this.listeners.clear();
    this.onceListeners.clear();
  }
}

// Global singleton for cross-system communication
export const eventBus = new EventBus();

// Standard event types for consistency
export const GameEvents = {
  // Game state
  GAME_START: 'game:start',
  GAME_PAUSE: 'game:pause',
  GAME_RESUME: 'game:resume',
  GAME_OVER: 'game:over',
  WAVE_START: 'wave:start',
  WAVE_COMPLETE: 'wave:complete',
  WAVE_BOSS: 'wave:boss',

  // Player
  SCORE_CHANGED: 'player:score',
  HEALTH_CHANGED: 'player:health',
  POWER_CHANGED: 'player:power',
  UPGRADE_PURCHASED: 'player:upgrade',

  // Enemies
  ENEMY_SPAWNED: 'enemy:spawned',
  ENEMY_KILLED: 'enemy:killed',
  ENEMY_REACHED_CASTLE: 'enemy:reached',
  BOSS_SPAWNED: 'enemy:boss',

  // Physics/Collision
  COLLISION_ENEMY_ENEMY: 'collision:enemy-enemy',
  COLLISION_ENEMY_CASTLE: 'collision:enemy-castle',
  COLLISION_PROJECTILE: 'collision:projectile',

  // Input/AR
  HAND_DETECTED: 'input:hand',
  GESTURE_THROW: 'input:throw',
  GESTURE_SHIELD: 'input:shield',
  GESTURE_SPECIAL: 'input:special',
  CALIBRATION_COMPLETE: 'ar:calibrated',

  // Audio
  AUDIO_PLAY: 'audio:play',
  AUDIO_MUTE: 'audio:mute',

  // UI
  UI_TOAST: 'ui:toast',
  UI_ACHIEVEMENT: 'ui:achievement',
  SETTINGS_CHANGED: 'ui:settings',

  // Performance
  PERFORMANCE_WARNING: 'perf:warning',
  FPS_DROP: 'perf:fps',
};