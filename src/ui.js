(function (global) {
  'use strict';

  const { LEVELS, PAINT_COLORS, getLevelById } = global.BeatPainter;

  function formatTimeMs(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatTimeSec(sec) {
    const clamped = Math.max(0, Math.ceil(sec));
    const mins = Math.floor(clamped / 60);
    const rem = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function renderStarsHtml(count) {
    let html = '';
    for (let i = 1; i <= 3; i += 1) {
      html += i <= count ? '<span>★</span>' : '<span class="star-empty">★</span>';
    }
    return html;
  }

  class UIController {
    constructor(stateManager, callbacks) {
      this.state = stateManager;
      this.callbacks = callbacks;
      this.feedbackTimer = null;
      this.lastRenderedBlueprintLevelId = null;
      this.lastRenderedPaletteLevelId = null;
      this.el = this._queryElements();
    }

    _queryElements() {
      const doc = global.document;
      return {
        screens: {
          menu: doc.getElementById('screen-menu'),
          levels: doc.getElementById('screen-levels'),
          instructions: doc.getElementById('screen-instructions'),
          game: doc.getElementById('screen-game'),
        },
        menu: {
          levelsCleared: doc.getElementById('menu-levels-cleared'),
          starsEarned: doc.getElementById('menu-stars-earned'),
          bestScore: doc.getElementById('menu-best-score'),
          playBtnLabel: doc.getElementById('btn-menu-play-label'),
          muteBtn: doc.getElementById('btn-menu-mute'),
          calibrationSlider: doc.getElementById('calibration-slider'),
          calibrationValue: doc.getElementById('calibration-value'),
          resetBtn: doc.getElementById('btn-menu-reset'),
          resetConfirmBox: doc.getElementById('reset-confirm-box'),
        },
        levels: {
          progressPill: doc.getElementById('levels-progress-pill'),
          cardsContainer: doc.getElementById('level-cards-container'),
        },
        hud: {
          muteBtn: doc.getElementById('btn-hud-mute'),
          levelCode: doc.getElementById('hud-level-code'),
          levelTitle: doc.getElementById('hud-level-title'),
          levelBpm: doc.getElementById('hud-level-bpm'),
          progressText: doc.getElementById('hud-progress-text'),
          progressBar: doc.getElementById('hud-progress-bar'),
          hearts: doc.getElementById('hud-hearts'),
          score: doc.getElementById('hud-score'),
          combo: doc.getElementById('hud-combo'),
          timerLabel: doc.getElementById('hud-timer-label'),
          timer: doc.getElementById('hud-timer'),
          patternName: doc.getElementById('hud-pattern-name'),
          blueprintGrid: doc.getElementById('blueprint-grid'),
          paletteSwatches: doc.getElementById('palette-swatches'),
          tip: doc.getElementById('hud-tip'),
          feverBanner: doc.getElementById('hud-fever-banner'),
          feedbackPill: doc.getElementById('canvas-feedback-pill'),
          touchPaintBtn: doc.getElementById('btn-touch-paint'),
          touchColorBtn: doc.getElementById('btn-touch-color'),
        },
        overlays: {
          backdrop: doc.getElementById('overlay-backdrop'),
          pause: doc.getElementById('overlay-pause'),
          complete: doc.getElementById('overlay-complete'),
          gameover: doc.getElementById('overlay-gameover'),
          victory: doc.getElementById('overlay-victory'),
        },
        complete: {
          title: doc.getElementById('complete-title'),
          stars: doc.getElementById('complete-stars'),
          unlockBanner: doc.getElementById('complete-unlock-banner'),
          score: doc.getElementById('complete-score'),
          accuracy: doc.getElementById('complete-accuracy'),
          combo: doc.getElementById('complete-combo'),
          time: doc.getElementById('complete-time'),
          nextBtn: doc.getElementById('btn-complete-next'),
        },
        gameover: {
          reason: doc.getElementById('gameover-reason'),
          progress: doc.getElementById('gameover-progress'),
          score: doc.getElementById('gameover-score'),
          accuracy: doc.getElementById('gameover-accuracy'),
          combo: doc.getElementById('gameover-combo'),
        },
        victory: {
          stars: doc.getElementById('victory-stars'),
          levelScore: doc.getElementById('victory-level-score'),
          totalScore: doc.getElementById('victory-total-score'),
          totalStars: doc.getElementById('victory-total-stars'),
          avgAccuracy: doc.getElementById('victory-avg-accuracy'),
        },
      };
    }

    showScreen(screenName) {
      this.state.previousScreen = this.state.currentScreen;
      this.state.currentScreen = screenName;

      Object.entries(this.el.screens).forEach(([key, node]) => {
        if (!node) return;
        node.classList.toggle('is-active', key === screenName);
      });

      if (screenName !== 'game') {
        this.showOverlay(null);
      }
      if (screenName === 'menu') {
        this.renderMenu();
      } else if (screenName === 'levels') {
        this.renderLevelSelect();
      }
    }

    showOverlay(overlayName) {
      const { backdrop, pause, complete, gameover, victory } = this.el.overlays;
      const cards = { pause, complete, gameover, victory };

      Object.entries(cards).forEach(([key, card]) => {
        if (card) card.classList.toggle('is-hidden', key !== overlayName);
      });

      if (backdrop) {
        backdrop.classList.toggle('is-hidden', !overlayName);
      }
    }

    renderMenu() {
      const completed = this.state.getCompletedCount();
      const totalStars = this.state.getTotalStars();
      const totalScore = this.state.getTotalBestScore();
      const nextLvl = this.state.getNextPlayableLevel();

      this.el.menu.levelsCleared.textContent = `${completed} / 3`;
      this.el.menu.starsEarned.textContent = `${totalStars} / 9 ★`;
      this.el.menu.bestScore.textContent = totalScore.toLocaleString();

      if (completed === 3) {
        this.el.menu.playBtnLabel.textContent = 'Play Level 3 (Mastered)';
      } else if (completed > 0) {
        this.el.menu.playBtnLabel.textContent = `Continue • Level ${nextLvl}`;
      } else {
        this.el.menu.playBtnLabel.textContent = 'Start Level 1';
      }

      this.syncAudioAndCalibrationUI();
    }

    syncAudioAndCalibrationUI() {
      const muted = this.state.data.muted;
      const cal = this.state.data.calibrationMs;

      if (this.el.menu.muteBtn) {
        this.el.menu.muteBtn.textContent = muted ? '🔇 Sound Off' : '🔊 Sound On';
        this.el.menu.muteBtn.setAttribute('aria-pressed', String(muted));
      }
      if (this.el.hud.muteBtn) {
        this.el.hud.muteBtn.textContent = muted ? '🔇' : '🔊';
        this.el.hud.muteBtn.setAttribute('aria-pressed', String(muted));
      }
      if (this.el.menu.calibrationSlider) {
        this.el.menu.calibrationSlider.value = String(cal);
      }
      if (this.el.menu.calibrationValue) {
        this.el.menu.calibrationValue.textContent = `${cal >= 0 ? '+' : ''}${cal} ms`;
      }
    }

    renderLevelSelect() {
      const container = this.el.levels.cardsContainer;
      if (!container) return;

      this.el.levels.progressPill.textContent = `${this.state.data.unlockedLevel} / 3 Unlocked`;
      container.innerHTML = '';

      for (const level of LEVELS) {
        const unlocked = this.state.isLevelUnlocked(level.id);
        const stats = this.state.getLevelStats(level.id);

        const card = global.document.createElement('article');
        card.className = `level-card${unlocked ? '' : ' is-locked'}`;
        card.setAttribute('role', 'listitem');

        const statusBadge = !unlocked
          ? '<span class="badge badge-muted">🔒 Locked</span>'
          : stats.completed
            ? '<span class="badge badge-success">✓ Cleared</span>'
            : '<span class="badge badge-accent">Unlocked</span>';

        const timeLabel = level.timeLimitSec ? `${level.timeLimitSec}s Limit` : 'No Time Limit';
        const hazardLabel =
          level.blockers.length === 0 ? 'No Blockers' : `${level.blockers.length} Drones`;

        card.innerHTML = `
          <div class="level-card-top">
            <span class="badge badge-muted">${level.code} • ${level.difficulty}</span>
            ${statusBadge}
          </div>
          <div>
            <h3 class="level-card-title">${level.title}</h3>
            <p class="level-card-sub">${level.subtitle}</p>
          </div>
          <p class="level-card-desc">${level.description}</p>
          <div class="level-specs">
            <span class="spec-chip">${level.bpm} BPM</span>
            <span class="spec-chip">${level.gridSize}×${level.gridSize} Grid</span>
            <span class="spec-chip">${level.palette.length} Color${level.palette.length > 1 ? 's' : ''}</span>
            <span class="spec-chip">${hazardLabel}</span>
            <span class="spec-chip">${timeLabel}</span>
          </div>
          <div class="level-preview-row">
            <div class="mini-pattern-grid" data-preview-level="${level.id}"></div>
            <div class="level-card-stats">
              <div class="level-stars">${renderStarsHtml(stats.stars)}</div>
              <span>Best: <strong class="mono">${stats.bestScore.toLocaleString()}</strong></span>
              <span>Accuracy: <strong class="mono">${stats.bestAccuracy}%</strong></span>
            </div>
          </div>
        `;

        // Build mini-pattern grid cells
        const miniGrid = card.querySelector(`[data-preview-level="${level.id}"]`);
        miniGrid.style.gridTemplateColumns = `repeat(${level.gridSize}, 9px)`;
        for (let r = 0; r < level.gridSize; r += 1) {
          for (let c = 0; c < level.gridSize; c += 1) {
            const cell = global.document.createElement('span');
            cell.className = 'mini-pattern-cell';
            const colorId = level.targetTiles[`${r},${c}`];
            if (colorId) {
              cell.style.background = PAINT_COLORS[colorId].hex;
            }
            miniGrid.appendChild(cell);
          }
        }

        const actionBtn = global.document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = unlocked ? 'btn btn-primary' : 'btn btn-ghost';
        actionBtn.disabled = !unlocked;
        if (!unlocked) {
          actionBtn.textContent = `Complete Level ${level.id - 1} to Unlock`;
        } else {
          actionBtn.textContent = stats.completed ? `Replay Level ${level.id}` : `Play Level ${level.id}`;
          actionBtn.addEventListener('click', () => {
            if (this.callbacks.onStartLevel) {
              this.callbacks.onStartLevel(level.id);
            }
          });
        }
        card.appendChild(actionBtn);
        container.appendChild(card);
      }
    }

    updateHud(hudState) {
      const {
        level,
        paintedTiles,
        paintedCount,
        totalTargetCount,
        hearts,
        maxHearts,
        hasShield,
        isFever,
        score,
        combo,
        selectedColor,
        elapsedMs,
        remainingSec,
        tip,
        beatReady,
      } = hudState;

      this.el.hud.levelCode.textContent = level.code;
      this.el.hud.levelTitle.textContent = level.title;
      this.el.hud.levelBpm.textContent = `${level.bpm} BPM • ${level.gridSize}×${level.gridSize}`;
      this.el.hud.patternName.textContent = level.patternName;

      this.el.hud.progressText.textContent = `${paintedCount} / ${totalTargetCount}`;
      const pct = totalTargetCount > 0 ? Math.round((paintedCount / totalTargetCount) * 100) : 0;
      this.el.hud.progressBar.style.width = `${pct}%`;

      // Hearts & Shield
      let heartsHtml = '';
      for (let i = 0; i < maxHearts; i += 1) {
        heartsHtml += `<span class="heart-icon${i < hearts ? '' : ' is-lost'}" aria-hidden="true">♥</span>`;
      }
      if (hasShield) {
        heartsHtml += '<span class="shield-badge">🛡 SHIELD</span>';
      }
      this.el.hud.hearts.innerHTML = heartsHtml;
      this.el.hud.hearts.setAttribute('aria-label', `${hearts} of ${maxHearts} hearts remaining`);

      this.el.hud.score.textContent = score.toLocaleString();
      this.el.hud.combo.textContent = isFever ? `${combo}x ⚡` : `${combo}x`;

      if (remainingSec !== null) {
        this.el.hud.timerLabel.textContent = 'Time Left';
        this.el.hud.timer.textContent = formatTimeSec(remainingSec);
        this.el.hud.timer.classList.toggle('is-urgent', remainingSec <= 15);
      } else {
        this.el.hud.timerLabel.textContent = 'Practice';
        this.el.hud.timer.textContent = formatTimeMs(elapsedMs);
        this.el.hud.timer.classList.remove('is-urgent');
      }

      if (tip) {
        this.el.hud.tip.textContent = tip;
      }

      this.el.hud.feverBanner.classList.toggle('is-hidden', !isFever);

      if (this.el.hud.touchPaintBtn) {
        this.el.hud.touchPaintBtn.classList.toggle('is-beat-ready', beatReady);
      }
      if (this.el.hud.touchColorBtn) {
        this.el.hud.touchColorBtn.disabled = level.palette.length <= 1;
      }

      this._renderBlueprint(level, paintedTiles);
      this._renderPalette(level, selectedColor);
    }

    _renderBlueprint(level, paintedTiles) {
      const container = this.el.hud.blueprintGrid;
      if (!container) return;

      if (this.lastRenderedBlueprintLevelId !== level.id) {
        this.lastRenderedBlueprintLevelId = level.id;
        container.innerHTML = '';
        const cellPx = level.gridSize >= 7 ? 21 : 24;
        container.style.gridTemplateColumns = `repeat(${level.gridSize}, ${cellPx}px)`;

        for (let r = 0; r < level.gridSize; r += 1) {
          for (let c = 0; c < level.gridSize; c += 1) {
            const cell = global.document.createElement('div');
            cell.className = 'blueprint-cell';
            cell.style.width = `${cellPx}px`;
            cell.style.height = `${cellPx}px`;
            cell.dataset.key = `${r},${c}`;
            const targetId = level.targetTiles[`${r},${c}`];
            if (targetId) {
              const color = PAINT_COLORS[targetId];
              cell.classList.add('is-target');
              cell.style.borderColor = color.hex;
              cell.title = `${color.name} tile`;
            }
            container.appendChild(cell);
          }
        }
      }

      const cells = container.children;
      for (let i = 0; i < cells.length; i += 1) {
        const cell = cells[i];
        const key = cell.dataset.key;
        const targetId = level.targetTiles[key];
        if (!targetId) continue;
        const isDone = paintedTiles.get(key) === targetId;
        const color = PAINT_COLORS[targetId];
        cell.classList.toggle('is-painted', isDone);
        if (isDone) {
          cell.style.background = color.hex;
          cell.textContent = '✓';
        } else {
          cell.style.background = 'rgba(148, 163, 184, 0.08)';
          cell.textContent = '';
        }
      }
    }

    _renderPalette(level, selectedColor) {
      const container = this.el.hud.paletteSwatches;
      if (!container) return;

      if (this.lastRenderedPaletteLevelId !== level.id) {
        this.lastRenderedPaletteLevelId = level.id;
        container.innerHTML = '';

        level.palette.forEach((colorId, idx) => {
          const color = PAINT_COLORS[colorId];
          const btn = global.document.createElement('button');
          btn.type = 'button';
          btn.className = 'swatch-btn';
          btn.dataset.colorId = colorId;
          btn.style.setProperty('--swatch-color', color.hex);
          btn.style.setProperty('--swatch-glow', color.glow);
          btn.setAttribute('role', 'radio');
          btn.innerHTML = `
            <span class="swatch-left">
              <span class="swatch-dot" aria-hidden="true"></span>
              <span class="swatch-name">${color.name}</span>
            </span>
            <kbd>${idx + 1}</kbd>
          `;
          btn.addEventListener('click', () => {
            if (this.callbacks.onSelectColorIndex) {
              this.callbacks.onSelectColorIndex(idx);
            }
          });
          container.appendChild(btn);
        });
      }

      const buttons = container.querySelectorAll('.swatch-btn');
      buttons.forEach((btn) => {
        const active = btn.dataset.colorId === selectedColor;
        btn.classList.toggle('is-selected', active);
        btn.setAttribute('aria-checked', String(active));
      });
    }

    showFeedbackPill(text, color = '#22d3ee') {
      const pill = this.el.hud.feedbackPill;
      if (!pill) return;
      pill.textContent = text;
      pill.style.color = color;
      pill.style.borderColor = color;
      pill.classList.add('is-visible');

      if (this.feedbackTimer) {
        global.clearTimeout(this.feedbackTimer);
      }
      this.feedbackTimer = global.setTimeout(() => {
        pill.classList.remove('is-visible');
      }, 1600);
    }

    showLevelComplete(summary, unlockInfo) {
      const lvl = getLevelById(summary.levelId);
      this.el.complete.title.textContent = `${lvl.code}: ${lvl.title} Cleared!`;
      this.el.complete.stars.innerHTML = renderStarsHtml(summary.stars);
      this.el.complete.score.textContent = summary.score.toLocaleString();
      this.el.complete.accuracy.textContent = `${summary.accuracy}%`;
      this.el.complete.combo.textContent = `${summary.maxCombo}x`;
      this.el.complete.time.textContent = formatTimeMs(summary.elapsedMs);

      if (unlockInfo && unlockInfo.newlyUnlockedLevel) {
        const nextLvl = getLevelById(unlockInfo.newlyUnlockedLevel);
        this.el.complete.unlockBanner.textContent = `🔓 Unlocked ${nextLvl.code}: ${nextLvl.title}!`;
        this.el.complete.unlockBanner.classList.remove('is-hidden');
      } else {
        this.el.complete.unlockBanner.classList.add('is-hidden');
      }

      this.el.complete.nextBtn.classList.toggle('is-hidden', summary.levelId >= 3);
      this.showOverlay('complete');
    }

    showFinalVictory(summary) {
      this.el.victory.stars.innerHTML = renderStarsHtml(summary.stars);
      this.el.victory.levelScore.textContent = summary.score.toLocaleString();
      this.el.victory.totalScore.textContent = this.state.getTotalBestScore().toLocaleString();
      this.el.victory.totalStars.textContent = `${this.state.getTotalStars()} / 9 ★`;
      this.el.victory.avgAccuracy.textContent = `${this.state.getAverageAccuracy()}%`;
      this.showOverlay('victory');
    }

    showGameOver(summary) {
      this.el.gameover.reason.textContent = summary.reason;
      this.el.gameover.progress.textContent = `${summary.paintedCount} / ${summary.totalCount}`;
      this.el.gameover.score.textContent = summary.score.toLocaleString();
      this.el.gameover.accuracy.textContent = `${summary.accuracy}%`;
      this.el.gameover.combo.textContent = `${summary.maxCombo}x`;
      this.showOverlay('gameover');
    }
  }

  global.BeatPainter = global.BeatPainter || {};
  global.BeatPainter.UIController = UIController;
})(window);
