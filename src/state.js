(function (global) {
  'use strict';

  const STORAGE_KEY = 'beat_painter_g0356_v1';

  function createDefaultSave() {
    return {
      unlockedLevel: 1,
      muted: false,
      calibrationMs: 0,
      levels: {
        1: { completed: false, bestScore: 0, bestAccuracy: 0, stars: 0 },
        2: { completed: false, bestScore: 0, bestAccuracy: 0, stars: 0 },
        3: { completed: false, bestScore: 0, bestAccuracy: 0, stars: 0 },
      },
    };
  }

  function safeRead() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function safeWrite(data) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      // Fallback gracefully when storage is unavailable
    }
  }

  class GameStateManager {
    constructor() {
      this.data = this._load();
      this.currentScreen = 'menu';
      this.previousScreen = 'menu';
      this.activeLevelId = 1;
    }

    _load() {
      const defaults = createDefaultSave();
      const parsed = safeRead();
      if (!parsed || typeof parsed !== 'object') return defaults;

      const merged = createDefaultSave();
      merged.unlockedLevel = Math.min(3, Math.max(1, Number(parsed.unlockedLevel) || 1));
      merged.muted = Boolean(parsed.muted);
      merged.calibrationMs = Math.max(-120, Math.min(120, Number(parsed.calibrationMs) || 0));

      for (const id of [1, 2, 3]) {
        const src = parsed.levels && parsed.levels[id];
        if (src && typeof src === 'object') {
          merged.levels[id] = {
            completed: Boolean(src.completed),
            bestScore: Math.max(0, Number(src.bestScore) || 0),
            bestAccuracy: Math.min(100, Math.max(0, Number(src.bestAccuracy) || 0)),
            stars: Math.min(3, Math.max(0, Number(src.stars) || 0)),
          };
        }
      }

      if (merged.levels[1].completed && merged.unlockedLevel < 2) merged.unlockedLevel = 2;
      if (merged.levels[2].completed && merged.unlockedLevel < 3) merged.unlockedLevel = 3;

      return merged;
    }

    save() {
      safeWrite(this.data);
    }

    isLevelUnlocked(levelId) {
      const id = Number(levelId);
      return id >= 1 && id <= 3 && id <= this.data.unlockedLevel;
    }

    getLevelStats(levelId) {
      return this.data.levels[Number(levelId)] || {
        completed: false,
        bestScore: 0,
        bestAccuracy: 0,
        stars: 0,
      };
    }

    getCompletedCount() {
      return [1, 2, 3].filter((id) => this.data.levels[id].completed).length;
    }

    getTotalStars() {
      return [1, 2, 3].reduce((acc, id) => acc + this.data.levels[id].stars, 0);
    }

    getTotalBestScore() {
      return [1, 2, 3].reduce((acc, id) => acc + this.data.levels[id].bestScore, 0);
    }

    getAverageAccuracy() {
      const completed = [1, 2, 3].filter((id) => this.data.levels[id].completed);
      if (completed.length === 0) return 0;
      const sum = completed.reduce((acc, id) => acc + this.data.levels[id].bestAccuracy, 0);
      return Math.round(sum / completed.length);
    }

    getNextPlayableLevel() {
      for (const id of [1, 2, 3]) {
        if (this.isLevelUnlocked(id) && !this.data.levels[id].completed) {
          return id;
        }
      }
      return this.data.unlockedLevel;
    }

    toggleMute() {
      this.data.muted = !this.data.muted;
      this.save();
      return this.data.muted;
    }

    setCalibrationMs(ms) {
      this.data.calibrationMs = Math.max(-120, Math.min(120, Math.round(Number(ms) || 0)));
      this.save();
    }

    recordLevelCompletion(levelId, summary) {
      const id = Number(levelId);
      const record = this.data.levels[id];
      if (!record) return { newlyUnlockedLevel: null, stars: 1 };

      record.completed = true;
      if (summary.score > record.bestScore) record.bestScore = summary.score;
      if (summary.accuracy > record.bestAccuracy) record.bestAccuracy = summary.accuracy;
      if (summary.stars > record.stars) record.stars = summary.stars;

      let newlyUnlockedLevel = null;
      if (id < 3 && this.data.unlockedLevel < id + 1) {
        this.data.unlockedLevel = id + 1;
        newlyUnlockedLevel = id + 1;
      }

      this.save();
      return { newlyUnlockedLevel, stars: summary.stars };
    }

    resetProgress() {
      const { muted, calibrationMs } = this.data;
      this.data = createDefaultSave();
      this.data.muted = muted;
      this.data.calibrationMs = calibrationMs;
      this.save();
    }
  }

  global.BeatPainter = global.BeatPainter || {};
  global.BeatPainter.GameStateManager = GameStateManager;
})(window);
