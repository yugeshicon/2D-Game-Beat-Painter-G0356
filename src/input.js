(function (global) {
  'use strict';

  /**
   * Unified Input Controller handling keyboard, canvas pointer/click, and touch pad controls.
   */
  class InputController {
    constructor({
      canvas,
      onMove,
      onPaint,
      onCanvasTileTap,
      onSelectColorIndex,
      onCycleColor,
      onPauseToggle,
      onRestart,
      onMuteToggle,
      getTileFromCanvasPoint,
    }) {
      this.canvas = canvas;
      this.onMove = onMove;
      this.onPaint = onPaint;
      this.onCanvasTileTap = onCanvasTileTap;
      this.onSelectColorIndex = onSelectColorIndex;
      this.onCycleColor = onCycleColor;
      this.onPauseToggle = onPauseToggle;
      this.onRestart = onRestart;
      this.onMuteToggle = onMuteToggle;
      this.getTileFromCanvasPoint = getTileFromCanvasPoint;

      this.enabled = false;
      this._boundKeyDown = this._handleKeyDown.bind(this);
      this._boundPointerDown = this._handlePointerDown.bind(this);
      this._boundTouchControls = [];
    }

    attach() {
      global.addEventListener('keydown', this._boundKeyDown);
      if (this.canvas) {
        this.canvas.addEventListener('pointerdown', this._boundPointerDown);
      }
      this._bindTouchButtons();
    }

    detach() {
      global.removeEventListener('keydown', this._boundKeyDown);
      if (this.canvas) {
        this.canvas.removeEventListener('pointerdown', this._boundPointerDown);
      }
      for (const { el, handler } of this._boundTouchControls) {
        el.removeEventListener('pointerdown', handler);
      }
      this._boundTouchControls = [];
    }

    setGameplayActive(active) {
      this.enabled = Boolean(active);
    }

    _bindTouchButtons() {
      const dirMap = {
        up: [-1, 0],
        down: [1, 0],
        left: [0, -1],
        right: [0, 1],
      };

      const dpadButtons = global.document.querySelectorAll('.dpad-btn[data-dir]');
      dpadButtons.forEach((btn) => {
        const handler = (e) => {
          e.preventDefault();
          if (!this.enabled) return;
          const dir = dirMap[btn.dataset.dir];
          if (dir) this.onMove(dir[0], dir[1]);
        };
        btn.addEventListener('pointerdown', handler);
        this._boundTouchControls.push({ el: btn, handler });
      });

      const paintPad = global.document.getElementById('btn-touch-paint');
      if (paintPad) {
        const handler = (e) => {
          e.preventDefault();
          if (!this.enabled) return;
          this.onPaint();
        };
        paintPad.addEventListener('pointerdown', handler);
        this._boundTouchControls.push({ el: paintPad, handler });
      }

      const colorPad = global.document.getElementById('btn-touch-color');
      if (colorPad) {
        const handler = (e) => {
          e.preventDefault();
          if (!this.enabled) return;
          this.onCycleColor(1);
        };
        colorPad.addEventListener('pointerdown', handler);
        this._boundTouchControls.push({ el: colorPad, handler });
      }
    }

    _handleKeyDown(e) {
      // Allow Escape/P to toggle pause when in game or paused
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (this.onPauseToggle) {
          this.onPauseToggle();
        }
        return;
      }

      if (!this.enabled) return;

      // Prevent page scroll for gameplay keys
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Spacebar'].includes(e.key)) {
        e.preventDefault();
      }

      if (e.repeat && (e.key === ' ' || e.key === 'Enter')) {
        return;
      }

      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          this.onMove(-1, 0);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          this.onMove(1, 0);
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          this.onMove(0, -1);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          this.onMove(0, 1);
          break;
        case ' ':
        case 'Spacebar':
        case 'Enter':
        case 'j':
        case 'J':
          this.onPaint();
          break;
        case '1':
          this.onSelectColorIndex(0);
          break;
        case '2':
          this.onSelectColorIndex(1);
          break;
        case '3':
          this.onSelectColorIndex(2);
          break;
        case 'q':
        case 'Q':
          this.onCycleColor(-1);
          break;
        case 'e':
        case 'E':
        case 'Tab':
          e.preventDefault();
          this.onCycleColor(1);
          break;
        case 'r':
        case 'R':
          this.onRestart();
          break;
        case 'm':
        case 'M':
          this.onMuteToggle();
          break;
        default:
          break;
      }
    }

    _handlePointerDown(e) {
      if (!this.enabled || !this.canvas || !this.getTileFromCanvasPoint) return;
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      const hit = this.getTileFromCanvasPoint(x, y);
      if (!hit) return;

      if (hit.type === 'beatbar') {
        this.onPaint();
        return;
      }

      if (hit.type === 'tile') {
        this.onCanvasTileTap(hit.row, hit.col);
      }
    }
  }

  global.BeatPainter = global.BeatPainter || {};
  global.BeatPainter.InputController = InputController;
})(window);
