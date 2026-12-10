(function (global) {
  'use strict';

  const {
    GameStateManager,
    RhythmAudio,
    CanvasRenderer,
    BeatPainterEngine,
    InputController,
    UIController,
  } = global.BeatPainter;

  function initApp() {
    const doc = global.document;
    const canvas = doc.getElementById('game-canvas');

    const stateManager = new GameStateManager();
    const audio = new RhythmAudio();
    audio.setMuted(stateManager.data.muted);

    const renderer = new CanvasRenderer(canvas);
    let engine = null;
    let ui = null;
    let returnFromInstructionsTo = 'menu';

    function launchLevel(levelId) {
      if (!stateManager.isLevelUnlocked(levelId)) {
        return false;
      }
      ui.showScreen('game');
      ui.showOverlay(null);
      const started = engine.startLevel(levelId);
      input.setGameplayActive(started);
      return started;
    }

    function togglePause() {
      if (stateManager.currentScreen !== 'game') return;
      if (engine.status === 'playing') {
        engine.pause();
        input.setGameplayActive(false);
        ui.showOverlay('pause');
      } else if (engine.status === 'paused') {
        ui.showOverlay(null);
        engine.resume();
        input.setGameplayActive(true);
      }
    }

    function toggleMute() {
      const muted = stateManager.toggleMute();
      audio.setMuted(muted);
      ui.syncAudioAndCalibrationUI();
    }

    function openInstructions(fromContext) {
      returnFromInstructionsTo = fromContext;
      ui.showScreen('instructions');
    }

    ui = new UIController(stateManager, {
      onStartLevel: (id) => launchLevel(id),
      onSelectColorIndex: (idx) => engine.selectColorByIndex(idx),
    });

    engine = new BeatPainterEngine({
      stateManager,
      audio,
      renderer,
      callbacks: {
        onHudUpdate: (hudState) => ui.updateHud(hudState),
        onFeedback: (text, color) => ui.showFeedbackPill(text, color),
        onLevelComplete: (summary, unlockInfo) => {
          input.setGameplayActive(false);
          if (summary.levelId === 3) {
            ui.showFinalVictory(summary);
          } else {
            ui.showLevelComplete(summary, unlockInfo);
          }
        },
        onGameOver: (summary) => {
          input.setGameplayActive(false);
          ui.showGameOver(summary);
        },
      },
    });

    const input = new InputController({
      canvas,
      onMove: (dr, dc) => engine.movePlayer(dr, dc),
      onPaint: () => engine.attemptPaint(),
      onCanvasTileTap: (r, c) => engine.handleCanvasTileTap(r, c),
      onSelectColorIndex: (idx) => engine.selectColorByIndex(idx),
      onCycleColor: (step) => engine.cycleColor(step),
      onPauseToggle: () => togglePause(),
      onRestart: () => {
        if (stateManager.currentScreen === 'game' && (engine.status === 'playing' || engine.status === 'paused')) {
          launchLevel(stateManager.activeLevelId);
        }
      },
      onMuteToggle: () => toggleMute(),
      getTileFromCanvasPoint: (x, y) => renderer.hitTest(x, y),
    });
    input.attach();

    // ==================== WIRE MENU & SCREEN BUTTONS ====================
    doc.getElementById('btn-menu-play').addEventListener('click', () => {
      audio.unlock();
      launchLevel(stateManager.getNextPlayableLevel());
    });

    doc.getElementById('btn-menu-levels').addEventListener('click', () => {
      audio.unlock();
      ui.showScreen('levels');
    });

    doc.getElementById('btn-menu-help').addEventListener('click', () => {
      openInstructions('menu');
    });

    doc.getElementById('btn-menu-mute').addEventListener('click', toggleMute);

    const calSlider = doc.getElementById('calibration-slider');
    calSlider.addEventListener('input', (e) => {
      stateManager.setCalibrationMs(Number(e.target.value));
      ui.syncAudioAndCalibrationUI();
    });

    const resetBtn = doc.getElementById('btn-menu-reset');
    const resetConfirmBox = doc.getElementById('reset-confirm-box');
    resetBtn.addEventListener('click', () => {
      resetConfirmBox.classList.remove('is-hidden');
    });
    doc.getElementById('btn-reset-cancel').addEventListener('click', () => {
      resetConfirmBox.classList.add('is-hidden');
    });
    doc.getElementById('btn-reset-confirm').addEventListener('click', () => {
      stateManager.resetProgress();
      resetConfirmBox.classList.add('is-hidden');
      ui.renderMenu();
    });

    // Level Select
    doc.getElementById('btn-levels-back').addEventListener('click', () => {
      ui.showScreen('menu');
    });

    // Instructions
    doc.getElementById('btn-instructions-back').addEventListener('click', () => {
      if (returnFromInstructionsTo === 'paused') {
        ui.showScreen('game');
        ui.showOverlay('pause');
      } else {
        ui.showScreen('menu');
      }
    });

    doc.getElementById('btn-instructions-play').addEventListener('click', () => {
      audio.unlock();
      if (returnFromInstructionsTo === 'paused') {
        ui.showScreen('game');
        ui.showOverlay(null);
        engine.resume();
        input.setGameplayActive(true);
      } else {
        launchLevel(stateManager.getNextPlayableLevel());
      }
    });

    // HUD Controls
    doc.getElementById('btn-hud-pause').addEventListener('click', togglePause);
    doc.getElementById('btn-hud-restart').addEventListener('click', () => {
      launchLevel(stateManager.activeLevelId);
    });
    doc.getElementById('btn-hud-mute').addEventListener('click', toggleMute);
    doc.getElementById('btn-hud-help').addEventListener('click', () => {
      if (engine.status === 'playing') {
        engine.pause();
        input.setGameplayActive(false);
      }
      openInstructions('paused');
    });

    // Pause Overlay
    doc.getElementById('btn-pause-resume').addEventListener('click', togglePause);
    doc.getElementById('btn-pause-restart').addEventListener('click', () => {
      launchLevel(stateManager.activeLevelId);
    });
    doc.getElementById('btn-pause-help').addEventListener('click', () => {
      openInstructions('paused');
    });
    doc.getElementById('btn-pause-levels').addEventListener('click', () => {
      engine.stop();
      input.setGameplayActive(false);
      ui.showScreen('levels');
    });
    doc.getElementById('btn-pause-menu').addEventListener('click', () => {
      engine.stop();
      input.setGameplayActive(false);
      ui.showScreen('menu');
    });

    // Level Complete Overlay
    doc.getElementById('btn-complete-next').addEventListener('click', () => {
      const nextId = Math.min(3, stateManager.activeLevelId + 1);
      launchLevel(nextId);
    });
    doc.getElementById('btn-complete-replay').addEventListener('click', () => {
      launchLevel(stateManager.activeLevelId);
    });
    doc.getElementById('btn-complete-levels').addEventListener('click', () => {
      engine.stop();
      ui.showScreen('levels');
    });
    doc.getElementById('btn-complete-menu').addEventListener('click', () => {
      engine.stop();
      ui.showScreen('menu');
    });

    // Game Over Overlay
    doc.getElementById('btn-gameover-retry').addEventListener('click', () => {
      launchLevel(stateManager.activeLevelId);
    });
    doc.getElementById('btn-gameover-levels').addEventListener('click', () => {
      engine.stop();
      ui.showScreen('levels');
    });
    doc.getElementById('btn-gameover-menu').addEventListener('click', () => {
      engine.stop();
      ui.showScreen('menu');
    });

    // Final Victory Overlay
    doc.getElementById('btn-victory-replay').addEventListener('click', () => {
      launchLevel(3);
    });
    doc.getElementById('btn-victory-levels').addEventListener('click', () => {
      engine.stop();
      ui.showScreen('levels');
    });
    doc.getElementById('btn-victory-menu').addEventListener('click', () => {
      engine.stop();
      ui.showScreen('menu');
    });

    // Auto-pause if browser tab loses focus during active run
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden && stateManager.currentScreen === 'game' && engine.status === 'playing') {
        togglePause();
      }
    });

    // Initial render
    ui.showScreen('menu');

    // Expose safe debug/test hook for automated verification without modifying game rules
    global.BeatPainter.app = {
      stateManager,
      engine,
      ui,
      launchLevel,
      togglePause,
    };
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})(window);
