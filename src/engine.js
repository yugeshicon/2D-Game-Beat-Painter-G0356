(function (global) {
  'use strict';

  const { PAINT_COLORS, getLevelById } = global.BeatPainter;

  /**
   * Core Beat Painter Game Engine.
   * Manages the 60fps loop, pause-safe beat clock, blocker AI, sprite collision,
   * tile painting, particle FX, and level completion / game-over transitions.
   */
  class BeatPainterEngine {
    constructor({ stateManager, audio, renderer, callbacks }) {
      this.state = stateManager;
      this.audio = audio;
      this.renderer = renderer;
      this.callbacks = callbacks || {};

      this.status = 'idle'; // 'idle' | 'playing' | 'paused' | 'ended'
      this.level = null;
      this.rafId = null;
      this.lastFrameTs = 0;

      // Dynamic run state
      this.activeElapsedMs = 0;
      this.beatIntervalMs = 600;
      this.lastProcessedBeat = -1;

      this.paintedTiles = new Map();
      this.smudgeTiles = new Map(); // key -> remainingMs
      this.totalTargetCount = 0;

      this.player = { row: 0, col: 0, visRow: 0, visCol: 0 };
      this.selectedColor = 'cyan';
      this.blockers = [];
      this.particles = [];
      this.floatingTexts = [];

      this.hearts = 3;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.paintAttempts = 0;
      this.onBeatHits = 0;
      this.isFever = false;
      this.hasShield = false;
      this.invulnTimerMs = 0;
      this.shakeMs = 0;
      this.lastTip = '';
    }

    startLevel(levelId) {
      if (!this.state.isLevelUnlocked(levelId)) {
        return false;
      }

      this.stop();
      this.level = getLevelById(levelId);
      this.state.activeLevelId = this.level.id;

      this.activeElapsedMs = 0;
      this.beatIntervalMs = 60000 / this.level.bpm;
      this.lastProcessedBeat = 0;

      this.paintedTiles = new Map();
      this.smudgeTiles = new Map();
      this.totalTargetCount = Object.keys(this.level.targetTiles).length;

      this.player = {
        row: this.level.playerStart.row,
        col: this.level.playerStart.col,
        visRow: this.level.playerStart.row,
        visCol: this.level.playerStart.col,
      };
      this.selectedColor = this.level.palette[0];

      this.blockers = this.level.blockers.map((def) => {
        const startPos = def.path[def.startIndex] || def.path[0];
        const b = {
          ...def,
          pathIndex: def.startIndex || 0,
          dir: def.startDir || 1,
          row: startPos.row,
          col: startPos.col,
          visRow: startPos.row,
          visCol: startPos.col,
          nextPos: null,
        };
        b.nextPos = this._peekNextBlockerPos(b);
        return b;
      });

      this.particles = [];
      this.floatingTexts = [];
      this.hearts = this.level.maxHearts;
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.paintAttempts = 0;
      this.onBeatHits = 0;
      this.isFever = false;
      this.hasShield = false;
      this.invulnTimerMs = 0;
      this.shakeMs = 0;
      this.lastTip = this.level.tips[0] || '';

      this.status = 'playing';
      this.lastFrameTs = global.performance.now();

      this.audio.unlock();
      this.audio.playBeatTick(0, this.level.musicMood);

      this._notifyHud();
      this._renderFrame();
      this._scheduleFrame();
      return true;
    }

    pause() {
      if (this.status !== 'playing') return;
      this.status = 'paused';
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this._notifyHud();
    }

    resume() {
      if (this.status !== 'paused') return;
      this.status = 'playing';
      this.lastFrameTs = global.performance.now();
      this.audio.unlock();
      this._notifyHud();
      this._scheduleFrame();
    }

    stop() {
      this.status = 'idle';
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    movePlayer(dRow, dCol) {
      if (this.status !== 'playing' || !this.level) return;
      const nextRow = Math.max(0, Math.min(this.level.gridSize - 1, this.player.row + dRow));
      const nextCol = Math.max(0, Math.min(this.level.gridSize - 1, this.player.col + dCol));
      if (nextRow === this.player.row && nextCol === this.player.col) return;

      this.player.row = nextRow;
      this.player.col = nextCol;
      this.audio.unlock();
      this.audio.playStep();
      this._checkCollisions();
      this._updateDynamicTip();
      this._notifyHud();
    }

    handleCanvasTileTap(row, col) {
      if (this.status !== 'playing' || !this.level) return;
      if (row === this.player.row && col === this.player.col) {
        this.attemptPaint();
        return;
      }
      const dr = row - this.player.row;
      const dc = col - this.player.col;
      if (Math.abs(dr) >= Math.abs(dc)) {
        this.movePlayer(Math.sign(dr), 0);
      } else {
        this.movePlayer(0, Math.sign(dc));
      }
    }

    selectColorByIndex(idx) {
      if (!this.level) return;
      if (idx < 0 || idx >= this.level.palette.length) return;
      const nextColor = this.level.palette[idx];
      if (nextColor === this.selectedColor) return;
      this.selectedColor = nextColor;
      this.audio.unlock();
      this.audio.playColorSwitch(idx);
      this._notifyHud();
    }

    cycleColor(step = 1) {
      if (!this.level || this.level.palette.length <= 1) return;
      const curIdx = this.level.palette.indexOf(this.selectedColor);
      const len = this.level.palette.length;
      const nextIdx = (curIdx + step + len) % len;
      this.selectColorByIndex(nextIdx);
    }

    attemptPaint() {
      if (this.status !== 'playing' || !this.level) return;
      this.audio.unlock();

      const key = `${this.player.row},${this.player.col}`;
      const targetColor = this.level.targetTiles[key];
      const existingPaint = this.paintedTiles.get(key);
      const centerPt = this._getTileCenterPx(this.player.row, this.player.col);

      // Case 1: Non-target empty tile
      if (!targetColor) {
        this.paintAttempts += 1;
        this.combo = 0;
        this.isFever = false;
        this.smudgeTiles.set(key, 380);
        this.audio.playDamage();
        this._spawnFloatingText(centerPt.x, centerPt.y - 10, 'WRONG TILE! -1 ❤', '#fb7185');
        this._spawnParticles(centerPt.x, centerPt.y, '#f43f5e', 12);
        this._applyDamage('Painted outside pattern');
        this._notifyHud();
        return;
      }

      // Case 2: Already painted correctly
      if (existingPaint === targetColor) {
        this._spawnFloatingText(centerPt.x, centerPt.y - 8, 'ALREADY PAINTED', '#94a3b8');
        return;
      }

      // Case 3: Wrong ink color selected
      if (this.selectedColor !== targetColor) {
        const needed = PAINT_COLORS[targetColor];
        this.paintAttempts += 1;
        this.combo = 0;
        this.isFever = false;
        this.audio.playPaint('miss');
        this._spawnFloatingText(
          centerPt.x,
          centerPt.y - 10,
          `NEED ${needed.short.toUpperCase()} [${needed.keyHint}]`,
          needed.hex
        );
        this._showFeedbackPill(`Switch to ${needed.name} (Key ${needed.keyHint})`, needed.hex);
        this._notifyHud();
        return;
      }

      // Case 4: Valid target tile & matching color -> Judge beat timing!
      const deltaMs = this._getNearestBeatDeltaMs();
      let judgment = 'miss';
      if (deltaMs <= this.level.perfectWindowMs) {
        judgment = 'perfect';
      } else if (deltaMs <= this.level.goodWindowMs) {
        judgment = 'good';
      }

      this.paintAttempts += 1;

      if (judgment === 'miss') {
        this.combo = 0;
        this.isFever = false;
        this.audio.playPaint('miss');
        this._spawnParticles(centerPt.x, centerPt.y, '#94a3b8', 7);
        this._spawnFloatingText(centerPt.x, centerPt.y - 10, 'OFF-BEAT!', '#fbbf24');
        this._showFeedbackPill('Wait for the Beat Ring pulse!', '#fbbf24');
        this._notifyHud();
        return;
      }

      // Successful on-beat paint!
      this.paintedTiles.set(key, this.selectedColor);
      this.onBeatHits += 1;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);

      const wasFever = this.isFever;
      if (!this.isFever && this.combo >= this.level.feverThreshold) {
        this.isFever = true;
        this.hasShield = true;
        this.audio.playFever();
        this._showFeedbackPill('FEVER MODE! 2× Score & Chroma Shield!', '#fbbf24');
      }

      const basePoints = judgment === 'perfect' ? 100 : 60;
      const comboMult = this.isFever ? 2 : 1 + Math.floor(this.combo / 4) * 0.25;
      const gained = Math.round(basePoints * comboMult);
      this.score += gained;

      this.audio.playPaint(judgment, this.combo);
      const paintHex = PAINT_COLORS[this.selectedColor].hex;
      this._spawnParticles(centerPt.x, centerPt.y, paintHex, judgment === 'perfect' ? 18 : 12);

      const label =
        judgment === 'perfect'
          ? `PERFECT! +${gained}`
          : `GOOD +${gained}`;
      this._spawnFloatingText(
        centerPt.x,
        centerPt.y - 12,
        label,
        judgment === 'perfect' ? '#22d3ee' : '#34d399'
      );

      if (!wasFever && this.isFever) {
        this._spawnFloatingText(centerPt.x, centerPt.y + 18, '⚡ FEVER SHIELD!', '#fbbf24');
      }

      this._updateDynamicTip();
      this._notifyHud();

      // Check win condition
      if (this.paintedTiles.size >= this.totalTargetCount) {
        this._handleLevelVictory();
      }
    }

    _scheduleFrame() {
      this.rafId = global.requestAnimationFrame((ts) => this._tick(ts));
    }

    _tick(ts) {
      if (this.status !== 'playing') return;

      const rawDt = ts - this.lastFrameTs;
      this.lastFrameTs = ts;
      // Clamp dt to avoid huge jumps on tab switch
      const dt = Math.min(80, Math.max(0, rawDt));

      this.activeElapsedMs += dt;
      if (this.invulnTimerMs > 0) {
        this.invulnTimerMs = Math.max(0, this.invulnTimerMs - dt);
      }
      if (this.shakeMs > 0) {
        this.shakeMs = Math.max(0, this.shakeMs - dt);
      }

      // Check countdown timer if level has one
      if (this.level.timeLimitSec !== null) {
        const remainingSec = this.level.timeLimitSec - this.activeElapsedMs / 1000;
        if (remainingSec <= 0) {
          this._handleGameOver("Time's up! The studio clock ran out.");
          return;
        }
      }

      // Advance beats
      const currentBeat = Math.floor(this.activeElapsedMs / this.beatIntervalMs);
      while (this.lastProcessedBeat < currentBeat) {
        this.lastProcessedBeat += 1;
        this._onBeat(this.lastProcessedBeat);
        if (this.status !== 'playing') return;
      }

      // Smooth visual interpolation for player & blockers
      const lerpAlpha = Math.min(1, dt * 0.022);
      this.player.visRow += (this.player.row - this.player.visRow) * lerpAlpha;
      this.player.visCol += (this.player.col - this.player.visCol) * lerpAlpha;

      for (const b of this.blockers) {
        b.visRow += (b.row - b.visRow) * lerpAlpha;
        b.visCol += (b.col - b.visCol) * lerpAlpha;
      }

      // Continuous visual sprite collision check
      this._checkCollisions();
      if (this.status !== 'playing') return;

      // Update particles, floating texts, smudge tiles
      this._updateEffects(dt);

      this._notifyHud();
      this._renderFrame();
      this._scheduleFrame();
    }

    _onBeat(beatNumber) {
      this.audio.playBeatTick(beatNumber, this.level.musicMood);

      for (const b of this.blockers) {
        if (beatNumber % b.stepEveryBeats === 0) {
          this._advanceBlocker(b);

          // Eraser drone washes away painted tiles it steps onto
          if (b.erasesPaint) {
            const bKey = `${b.row},${b.col}`;
            if (this.paintedTiles.has(bKey)) {
              this.paintedTiles.delete(bKey);
              this.audio.playErase();
              const pt = this._getTileCenterPx(b.row, b.col);
              this._spawnParticles(pt.x, pt.y, '#c084fc', 14);
              this._spawnFloatingText(pt.x, pt.y - 10, 'WASHED!', '#c084fc');
              this._showFeedbackPill('Eraser Drone washed a painted tile!', '#c084fc');
            }
          }
        }
      }

      this._checkCollisions();
    }

    _peekNextBlockerPos(b) {
      const len = b.path.length;
      if (len < 2) return b.path[0];
      if (b.mode === 'loop') {
        const nextIdx = (b.pathIndex + b.dir + len) % len;
        return b.path[nextIdx];
      }
      let nextIdx = b.pathIndex + b.dir;
      if (nextIdx >= len || nextIdx < 0) {
        nextIdx = b.pathIndex - b.dir;
      }
      return b.path[nextIdx];
    }

    _advanceBlocker(b) {
      const len = b.path.length;
      if (len < 2) return;
      if (b.mode === 'loop') {
        b.pathIndex = (b.pathIndex + b.dir + len) % len;
      } else {
        let nextIdx = b.pathIndex + b.dir;
        if (nextIdx >= len) {
          b.dir = -1;
          nextIdx = len - 2;
        } else if (nextIdx < 0) {
          b.dir = 1;
          nextIdx = 1;
        }
        b.pathIndex = nextIdx;
      }
      const pos = b.path[b.pathIndex];
      b.row = pos.row;
      b.col = pos.col;
      b.nextPos = this._peekNextBlockerPos(b);
    }

    _checkCollisions() {
      if (this.invulnTimerMs > 0 || this.status !== 'playing') return;

      for (const b of this.blockers) {
        const sameGridCell = b.row === this.player.row && b.col === this.player.col;
        const visualDist = Math.hypot(b.visRow - this.player.visRow, b.visCol - this.player.visCol);
        if (sameGridCell || visualDist < 0.42) {
          const pt = this._getTileCenterPx(this.player.row, this.player.col);
          if (this.hasShield) {
            this.hasShield = false;
            this.isFever = false;
            this.combo = 0;
            this.invulnTimerMs = 1300;
            this.audio.playShieldAbsorb();
            this._spawnParticles(pt.x, pt.y, '#38bdf8', 18);
            this._spawnFloatingText(pt.x, pt.y - 12, 'SHIELD ABSORBED!', '#38bdf8');
            this._showFeedbackPill('Chroma Shield absorbed the blocker hit!', '#38bdf8');
          } else {
            this.combo = 0;
            this.isFever = false;
            this.invulnTimerMs = 1400;
            this.shakeMs = 280;
            this.audio.playDamage();
            this._spawnParticles(pt.x, pt.y, '#f43f5e', 16);
            this._spawnFloatingText(pt.x, pt.y - 12, 'DRONE HIT! -1 ❤', '#fb7185');
            this._showFeedbackPill(`Collided with ${b.name}!`, '#fb7185');
            this._applyDamage(`Collided with ${b.name}`);
          }
          break;
        }
      }
    }

    _applyDamage(reason) {
      this.hearts = Math.max(0, this.hearts - 1);
      if (this.hearts <= 0) {
        this._handleGameOver(
          reason === 'Painted outside pattern'
            ? 'Brush integrity depleted from painting outside the pattern.'
            : 'Brush integrity depleted after colliding with patrol drones.'
        );
      }
    }

    _handleLevelVictory() {
      this.status = 'ended';
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }

      // Bonus points for remaining hearts & time
      const heartBonus = this.hearts * 150;
      const timeBonus =
        this.level.timeLimitSec !== null
          ? Math.max(0, Math.round(this.level.timeLimitSec - this.activeElapsedMs / 1000)) * 12
          : 0;
      this.score += heartBonus + timeBonus;

      const accuracy =
        this.paintAttempts > 0 ? Math.round((this.onBeatHits / this.paintAttempts) * 100) : 100;

      let stars = 1;
      if (accuracy >= 85 && this.hearts >= this.level.maxHearts - 1) {
        stars = 3;
      } else if (accuracy >= 65) {
        stars = 2;
      }

      this.audio.playVictory();
      this._renderFrame();

      const summary = {
        levelId: this.level.id,
        score: this.score,
        accuracy,
        stars,
        maxCombo: this.maxCombo,
        elapsedMs: Math.round(this.activeElapsedMs),
        paintedCount: this.paintedTiles.size,
        totalCount: this.totalTargetCount,
      };

      const unlockInfo = this.state.recordLevelCompletion(this.level.id, summary);
      if (this.callbacks.onLevelComplete) {
        this.callbacks.onLevelComplete(summary, unlockInfo);
      }
    }

    _handleGameOver(reason) {
      this.status = 'ended';
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }

      const accuracy =
        this.paintAttempts > 0 ? Math.round((this.onBeatHits / this.paintAttempts) * 100) : 0;

      this.audio.playGameOver();
      this._renderFrame();

      if (this.callbacks.onGameOver) {
        this.callbacks.onGameOver({
          levelId: this.level.id,
          reason,
          score: this.score,
          accuracy,
          maxCombo: this.maxCombo,
          paintedCount: this.paintedTiles.size,
          totalCount: this.totalTargetCount,
        });
      }
    }

    _getNearestBeatDeltaMs() {
      const effectiveMs = this.activeElapsedMs + (this.state.data.calibrationMs || 0);
      const nearestBeat = Math.round(effectiveMs / this.beatIntervalMs);
      return Math.abs(effectiveMs - nearestBeat * this.beatIntervalMs);
    }

    _getBeatPhase() {
      const effectiveMs = Math.max(0, this.activeElapsedMs + (this.state.data.calibrationMs || 0));
      return (effectiveMs % this.beatIntervalMs) / this.beatIntervalMs;
    }

    _getTileCenterPx(row, col) {
      const m = this.renderer.computeGridMetrics(this.level.gridSize);
      const step = m.cellSize + m.cellGap;
      return {
        x: m.gridOriginX + col * step + m.cellSize / 2,
        y: m.gridOriginY + row * step + m.cellSize / 2,
      };
    }

    _spawnParticles(x, y, color, count) {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = 45 + Math.random() * 140;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + Math.random() * 4,
          color,
          life: 420 + Math.random() * 180,
          maxLife: 600,
        });
      }
    }

    _spawnFloatingText(x, y, text, color) {
      this.floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 750,
        maxLife: 750,
      });
    }

    _updateEffects(dt) {
      const sec = dt / 1000;
      this.particles = this.particles.filter((p) => {
        p.x += p.vx * sec;
        p.y += p.vy * sec;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        return p.life > 0;
      });

      this.floatingTexts = this.floatingTexts.filter((ft) => {
        ft.y -= 28 * sec;
        ft.life -= dt;
        return ft.life > 0;
      });

      for (const [k, rem] of this.smudgeTiles.entries()) {
        if (rem - dt <= 0) this.smudgeTiles.delete(k);
        else this.smudgeTiles.set(k, rem - dt);
      }
    }

    _updateDynamicTip() {
      if (!this.level) return;
      const done = this.paintedTiles.size;
      if (done === 0) {
        this.lastTip = this.level.tips[0];
      } else if (done >= this.totalTargetCount - 1) {
        this.lastTip = 'Final tile! Lock onto the beat pulse to complete the pattern!';
      } else if (done >= Math.floor(this.totalTargetCount / 2)) {
        this.lastTip = this.level.tips[2] || this.level.tips[1];
      } else {
        this.lastTip = this.level.tips[1] || this.level.tips[0];
      }
    }

    _showFeedbackPill(text, color) {
      if (this.callbacks.onFeedback) {
        this.callbacks.onFeedback(text, color);
      }
    }

    _notifyHud() {
      if (!this.callbacks.onHudUpdate || !this.level) return;
      const remainingSec =
        this.level.timeLimitSec !== null
          ? Math.max(0, Math.ceil(this.level.timeLimitSec - this.activeElapsedMs / 1000))
          : null;
      const deltaMs = this._getNearestBeatDeltaMs();

      this.callbacks.onHudUpdate({
        level: this.level,
        status: this.status,
        paintedTiles: this.paintedTiles,
        paintedCount: this.paintedTiles.size,
        totalTargetCount: this.totalTargetCount,
        hearts: this.hearts,
        maxHearts: this.level.maxHearts,
        hasShield: this.hasShield,
        isFever: this.isFever,
        score: this.score,
        combo: this.combo,
        selectedColor: this.selectedColor,
        elapsedMs: this.activeElapsedMs,
        remainingSec,
        tip: this.lastTip,
        beatReady: deltaMs <= this.level.goodWindowMs,
      });
    }

    _renderFrame() {
      if (!this.level) return;
      this.renderer.render({
        level: this.level,
        paintedTiles: this.paintedTiles,
        player: this.player,
        blockers: this.blockers,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
        beatPhase: this._getBeatPhase(),
        nearestDeltaMs: this._getNearestBeatDeltaMs(),
        selectedColor: this.selectedColor,
        isFever: this.isFever,
        hasShield: this.hasShield,
        invulnTimerMs: this.invulnTimerMs,
        shakeMs: this.shakeMs,
        smudgeTiles: this.smudgeTiles,
      });
    }
  }

  global.BeatPainter = global.BeatPainter || {};
  global.BeatPainter.BeatPainterEngine = BeatPainterEngine;
})(window);
