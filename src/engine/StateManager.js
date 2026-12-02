/**
 * Finite State Machine for game states with transitions, guards, and persistence.
 */
import { eventBus, GameEvents } from './EventBus.js';

export const GameState = {
  LOADING: 'loading',
  PERMISSION: 'permission',
  CALIBRATING: 'calibrating',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'gameOver',
  MENU: 'menu',
  SETTINGS: 'settings',
  UPGRADES: 'upgrades',
};

export const StateTransitions = {
  [GameState.LOADING]: [GameState.PERMISSION, GameState.MENU],
  [GameState.PERMISSION]: [GameState.CALIBRATING, GameState.PLAYING, GameState.MENU],
  [GameState.CALIBRATING]: [GameState.PLAYING, GameState.PERMISSION],
  [GameState.PLAYING]: [GameState.PAUSED, GameState.GAME_OVER, GameState.MENU],
  [GameState.PAUSED]: [GameState.PLAYING, GameState.MENU],
  [GameState.GAME_OVER]: [GameState.MENU, GameState.PLAYING],
  [GameState.MENU]: [GameState.PLAYING, GameState.SETTINGS, GameState.UPGRADES, GameState.PERMISSION],
  [GameState.SETTINGS]: [GameState.MENU],
  [GameState.UPGRADES]: [GameState.MENU],
};

export class StateManager {
  constructor(game) {
    this.game = game;
    this.currentState = GameState.LOADING;
    this.previousState = null;
    this.stateData = new Map();
    this.transitionCallbacks = new Map();
    this.guardCallbacks = new Map();
    this.history = [];
    this.maxHistory = 20;
  }

  /** Get current state. */
  getState() {
    return this.currentState;
  }

  /** Get previous state. */
  getPreviousState() {
    return this.previousState;
  }

  /** Check if in a specific state. */
  is(state) {
    return this.currentState === state;
  }

  /** Check if can transition to target state. */
  canTransition(targetState) {
    const allowed = StateTransitions[this.currentState] || [];
    if (!allowed.includes(targetState)) return false;

    // Run guard callbacks
    const guards = this.guardCallbacks.get(`${this.currentState}->${targetState}`) || [];
    for (const guard of guards) {
      if (!guard(this.game)) return false;
    }
    return true;
  }

  /** Transition to a new state. */
  async transition(targetState, data = {}) {
    if (!this.canTransition(targetState)) {
      console.warn(`Invalid state transition: ${this.currentState} -> ${targetState}`);
      return false;
    }

    // Exit current state
    await this.exitState(this.currentState);

    this.previousState = this.currentState;
    this.currentState = targetState;
    this.history.push({ from: this.previousState, to: targetState, time: performance.now(), data });
    if (this.history.length > this.maxHistory) this.history.shift();

    // Enter new state
    await this.enterState(targetState, data);

    // Emit global event
    eventBus.emit(GameEvents.GAME_STATE_CHANGED, {
      from: this.previousState,
      to: targetState,
      data,
    });

    // Run transition callbacks
    const callbacks = this.transitionCallbacks.get(`${this.previousState}->${targetState}`) || [];
    for (const cb of callbacks) {
      try {
        await cb(this.game, data);
      } catch (e) {
        console.error(`Transition callback error:`, e);
      }
    }

    return true;
  }

  /** Called when entering a state. */
  async enterState(state, data) {
    const method = `onEnter${this.capitalize(state)}`;
    if (this[method]) await this[method](data);
    this.game.onStateEnter?.(state, data);
  }

  /** Called when exiting a state. */
  async exitState(state) {
    const method = `onExit${this.capitalize(state)}`;
    if (this[method]) await this[method]();
    this.game.onStateExit?.(state);
  }

  /** Register a transition callback. */
  onTransition(from, to, callback) {
    const key = `${from}->${to}`;
    if (!this.transitionCallbacks.has(key)) this.transitionCallbacks.set(key, []);
    this.transitionCallbacks.get(key).push(callback);
  }

  /** Register a guard callback (must return true to allow transition). */
  addGuard(from, to, callback) {
    const key = `${from}->${to}`;
    if (!this.guardCallbacks.has(key)) this.guardCallbacks.set(key, []);
    this.guardCallbacks.get(key).push(callback);
  }

  /** Store arbitrary data for current state. */
  setStateData(key, value) {
    this.stateData.set(key, value);
  }

  getStateData(key, defaultValue = null) {
    return this.stateData.get(key) ?? defaultValue;
  }

  clearStateData() {
    this.stateData.clear();
  }

  /** Persist state to localStorage. */
  persist(key = 'kale-state') {
    const data = {
      state: this.currentState,
      score: this.game.score,
      wave: this.game.currentWave,
      castleHealth: this.game.castleHealth,
      upgrades: this.game.upgrades,
      stats: this.game.stats,
      timestamp: Date.now(),
    };
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to persist state:', e);
    }
  }

  /** Restore state from localStorage. */
  restore(key = 'kale-state') {
    try {
      const data = JSON.parse(localStorage.getItem(key) || '{}');
      if (data.timestamp && Date.now() - data.timestamp < 7 * 24 * 60 * 60 * 1000) {
        return data;
      }
    } catch (e) {
      console.warn('Failed to restore state:', e);
    }
    return null;
  }

  capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // Default state enter/exit handlers
  async onEnterPlaying(data) {
    this.game.gameState = 'playing';
    this.game.lastFrame = performance.now();
    if (data.newGame) {
      this.game.score = 0;
      this.game.currentWave = 1;
      this.game.castleHealth = this.game.maxCastleHealth;
      this.game.handPower = this.game.maxHandPower;
      this.game.enemiesKilled = 0;
    }
    eventBus.emit(GameEvents.GAME_START, data);
  }

  async onExitPlaying() {
    this.game.handTracker?.stopTracking();
  }

  async onEnterPaused() {
    this.game.gameState = 'paused';
    eventBus.emit(GameEvents.GAME_PAUSE);
  }

  async onExitPaused() {
    this.game.lastFrame = performance.now();
    eventBus.emit(GameEvents.GAME_RESUME);
  }

  async onEnterGameOver(data) {
    this.game.gameState = 'gameOver';
    eventBus.emit(GameEvents.GAME_OVER, { score: this.game.score, wave: this.game.currentWave, ...data });
  }

  async onEnterCalibrating() {
    this.game.gameState = 'calibrating';
  }

  async onEnterPermission() {
    this.game.gameState = 'permission';
  }

  async onEnterMenu() {
    this.game.gameState = 'menu';
  }
}