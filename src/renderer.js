(function (global) {
  'use strict';

  const { PAINT_COLORS } = global.BeatPainter;

  /**
   * 2D HTML5 Canvas renderer for Beat Painter.
   * Logical canvas size: 600 x 670 (grid area top, beat timeline bar bottom).
   */
  class CanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.logicalWidth = 600;
      this.logicalHeight = 670;
      this.layout = {
        gridOriginX: 50,
        gridOriginY: 30,
        gridPixelSize: 500,
        cellSize: 100,
        cellGap: 8,
        beatBarRect: { x: 40, y: 566, w: 520, h: 78 },
      };
      this.resize();
    }

    resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.logicalWidth * dpr);
      this.canvas.height = Math.round(this.logicalHeight * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    computeGridMetrics(gridSize) {
      const gridPixelSize = 500;
      const gridOriginX = (this.logicalWidth - gridPixelSize) / 2;
      const gridOriginY = 28;
      const cellGap = gridSize >= 7 ? 6 : 8;
      const cellSize = (gridPixelSize - cellGap * (gridSize - 1)) / gridSize;
      this.layout = {
        gridOriginX,
        gridOriginY,
        gridPixelSize,
        cellSize,
        cellGap,
        gridSize,
        beatBarRect: { x: 40, y: 562, w: 520, h: 82 },
      };
      return this.layout;
    }

    hitTest(canvasX, canvasY) {
      // Convert physical canvas pixel coords back to logical 600x670 coords
      const dpr = this.canvas.width / this.logicalWidth;
      const lx = canvasX / dpr;
      const ly = canvasY / dpr;

      const { gridOriginX, gridOriginY, cellSize, cellGap, gridSize, beatBarRect } = this.layout;

      if (
        lx >= beatBarRect.x &&
        lx <= beatBarRect.x + beatBarRect.w &&
        ly >= beatBarRect.y &&
        ly <= beatBarRect.y + beatBarRect.h
      ) {
        return { type: 'beatbar' };
      }

      if (!gridSize) return null;
      const step = cellSize + cellGap;
      const relX = lx - gridOriginX;
      const relY = ly - gridOriginY;
      if (relX < 0 || relY < 0) return null;

      const col = Math.floor(relX / step);
      const row = Math.floor(relY / step);
      if (row < 0 || row >= gridSize || col < 0 || col >= gridSize) return null;

      const inCellX = relX - col * step;
      const inCellY = relY - row * step;
      if (inCellX <= cellSize && inCellY <= cellSize) {
        return { type: 'tile', row, col };
      }
      return null;
    }

    render(snapshot) {
      const {
        level,
        paintedTiles,
        player,
        blockers,
        particles,
        floatingTexts,
        beatPhase,
        nearestDeltaMs,
        selectedColor,
        isFever,
        hasShield,
        invulnTimerMs,
        shakeMs,
        smudgeTiles,
      } = snapshot;

      const ctx = this.ctx;
      const metrics = this.computeGridMetrics(level.gridSize);

      ctx.save();
      ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight);

      // Subtle screen shake on collision
      if (shakeMs > 0) {
        const intensity = Math.min(7, (shakeMs / 280) * 7);
        const sx = (Math.random() - 0.5) * intensity * 2;
        const sy = (Math.random() - 0.5) * intensity * 2;
        ctx.translate(sx, sy);
      }

      // Studio stage background
      this._drawStageBackdrop(ctx, metrics, beatPhase, isFever);

      // Blocker patrol tracks
      this._drawBlockerTracks(ctx, metrics, blockers);

      // Grid tiles
      this._drawGridTiles(ctx, metrics, level, paintedTiles, smudgeTiles, beatPhase, player);

      // Moving blockers
      this._drawBlockers(ctx, metrics, blockers, beatPhase);

      // Player Brush sprite + beat ring
      this._drawPlayerBrush(
        ctx,
        metrics,
        player,
        selectedColor,
        beatPhase,
        nearestDeltaMs,
        level,
        isFever,
        hasShield,
        invulnTimerMs
      );

      // Paint splash particles
      this._drawParticles(ctx, particles);

      // Floating hit judgments
      this._drawFloatingTexts(ctx, floatingTexts);

      // Integrated Bottom Beat Rhythm Track
      this._drawBeatTimeline(ctx, metrics.beatBarRect, beatPhase, nearestDeltaMs, level, selectedColor, isFever);

      ctx.restore();
    }

    _drawStageBackdrop(ctx, metrics, beatPhase, isFever) {
      const pad = 16;
      const x = metrics.gridOriginX - pad;
      const y = metrics.gridOriginY - pad;
      const w = metrics.gridPixelSize + pad * 2;
      const h = metrics.gridPixelSize + pad * 2;

      const bgGrad = ctx.createLinearGradient(x, y, x + w, y + h);
      bgGrad.addColorStop(0, '#0b1224');
      bgGrad.addColorStop(1, '#101933');
      this._roundRect(ctx, x, y, w, h, 20);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      // Subtle beat pulse border around board
      const pulse = Math.max(0, 1 - beatPhase * 2.2);
      ctx.strokeStyle = isFever
        ? `rgba(251, 191, 36, ${0.28 + pulse * 0.45})`
        : `rgba(34, 211, 238, ${0.14 + pulse * 0.28})`;
      ctx.lineWidth = isFever ? 2.5 : 1.5;
      ctx.stroke();
    }

    _drawBlockerTracks(ctx, metrics, blockers) {
      if (!blockers || blockers.length === 0) return;
      const { gridOriginX, gridOriginY, cellSize, cellGap } = metrics;
      const step = cellSize + cellGap;

      for (const b of blockers) {
        if (!b.path || b.path.length < 2) continue;
        ctx.save();
        ctx.beginPath();
        b.path.forEach((pt, idx) => {
          const cx = gridOriginX + pt.col * step + cellSize / 2;
          const cy = gridOriginY + pt.row * step + cellSize / 2;
          if (idx === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        });
        if (b.mode === 'loop') ctx.closePath();

        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = b.kind === 'eraser' ? 'rgba(168, 85, 247, 0.28)' : 'rgba(244, 63, 94, 0.22)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawGridTiles(ctx, metrics, level, paintedTiles, smudgeTiles, beatPhase, player) {
      const { gridOriginX, gridOriginY, cellSize, cellGap, gridSize } = metrics;
      const step = cellSize + cellGap;
      const pulse = 0.5 + 0.5 * Math.sin((1 - beatPhase) * Math.PI * 2);

      for (let r = 0; r < gridSize; r += 1) {
        for (let c = 0; c < gridSize; c += 1) {
          const key = `${r},${c}`;
          const x = gridOriginX + c * step;
          const y = gridOriginY + r * step;
          const targetColorId = level.targetTiles[key];
          const paintedColorId = paintedTiles.get(key);
          const isPlayerHere = player.row === r && player.col === c;

          this._roundRect(ctx, x, y, cellSize, cellSize, 10);

          if (paintedColorId) {
            const color = PAINT_COLORS[paintedColorId];
            const grad = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
            grad.addColorStop(0, color.hex);
            grad.addColorStop(1, color.dark);
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Crisp glossy inner sheen
            this._roundRect(ctx, x + 6, y + 6, cellSize - 12, cellSize * 0.28, 5);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.fill();
          } else if (targetColorId) {
            const color = PAINT_COLORS[targetColorId];
            ctx.fillStyle = isPlayerHere ? 'rgba(30, 41, 70, 0.95)' : 'rgba(19, 28, 52, 0.92)';
            ctx.fill();

            // Glowing target outline matching required color
            ctx.save();
            ctx.strokeStyle = color.hex;
            ctx.globalAlpha = 0.55 + pulse * 0.38;
            ctx.lineWidth = isPlayerHere ? 3 : 2.2;
            ctx.stroke();
            ctx.restore();

            // Subtle target dot + key-hint numeral in multi-color levels for fast glance
            ctx.save();
            ctx.beginPath();
            ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.16, 0, Math.PI * 2);
            ctx.fillStyle = color.hex;
            ctx.globalAlpha = level.palette.length > 1 ? 0.25 + pulse * 0.2 : 0.5 + pulse * 0.35;
            ctx.fill();
            if (level.palette.length > 1) {
              ctx.globalAlpha = 0.85;
              ctx.font = `700 ${Math.max(11, Math.round(cellSize * 0.24))}px ui-monospace, monospace`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = color.hex;
              ctx.fillText(color.keyHint, x + cellSize / 2, y + cellSize / 2 + 0.5);
            }
            ctx.restore();
          } else {
            ctx.fillStyle = isPlayerHere ? 'rgba(28, 38, 66, 0.9)' : 'rgba(15, 22, 41, 0.85)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          // Temporary wrong-tile smudge flash
          if (smudgeTiles && smudgeTiles.has(key)) {
            this._roundRect(ctx, x, y, cellSize, cellSize, 10);
            ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
            ctx.fill();
          }
        }
      }
    }

    _drawBlockers(ctx, metrics, blockers, beatPhase) {
      if (!blockers) return;
      const { gridOriginX, gridOriginY, cellSize, cellGap } = metrics;
      const step = cellSize + cellGap;

      for (const b of blockers) {
        const cx = gridOriginX + b.visCol * step + cellSize / 2;
        const cy = gridOriginY + b.visRow * step + cellSize / 2;
        const radius = cellSize * 0.31;

        // Telegraph next tile arrow
        if (b.nextPos) {
          const nx = gridOriginX + b.nextPos.col * step + cellSize / 2;
          const ny = gridOriginY + b.nextPos.row * step + cellSize / 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(nx, ny, cellSize * 0.12, 0, Math.PI * 2);
          ctx.fillStyle = b.kind === 'eraser' ? 'rgba(168, 85, 247, 0.35)' : 'rgba(244, 63, 94, 0.35)';
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        // Outer danger aura
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 5 + Math.sin(beatPhase * Math.PI * 2) * 2, 0, Math.PI * 2);
        ctx.fillStyle = b.kind === 'eraser' ? 'rgba(168, 85, 247, 0.22)' : 'rgba(244, 63, 94, 0.24)';
        ctx.fill();

        // Drone body (diamond for patrol, hexagon/ring for eraser)
        ctx.translate(cx, cy);
        if (b.kind === 'eraser') {
          ctx.rotate(beatPhase * Math.PI * 0.5);
          this._roundRect(ctx, -radius * 0.85, -radius * 0.85, radius * 1.7, radius * 1.7, 7);
          ctx.fillStyle = '#9333ea';
          ctx.fill();
          ctx.strokeStyle = '#e9d5ff';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Eraser X emblem
          ctx.beginPath();
          ctx.moveTo(-radius * 0.35, -radius * 0.35);
          ctx.lineTo(radius * 0.35, radius * 0.35);
          ctx.moveTo(radius * 0.35, -radius * 0.35);
          ctx.lineTo(-radius * 0.35, radius * 0.35);
          ctx.strokeStyle = '#faf5ff';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else {
          ctx.rotate(Math.PI / 4);
          this._roundRect(ctx, -radius * 0.82, -radius * 0.82, radius * 1.64, radius * 1.64, 6);
          ctx.fillStyle = b.color || '#f43f5e';
          ctx.fill();
          ctx.strokeStyle = '#ffe4e6';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Core eye
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
          ctx.fillStyle = '#fff1f2';
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawPlayerBrush(
      ctx,
      metrics,
      player,
      selectedColorId,
      beatPhase,
      nearestDeltaMs,
      level,
      isFever,
      hasShield,
      invulnTimerMs
    ) {
      const { gridOriginX, gridOriginY, cellSize, cellGap } = metrics;
      const step = cellSize + cellGap;
      const cx = gridOriginX + player.visCol * step + cellSize / 2;
      const cy = gridOriginY + player.visRow * step + cellSize / 2;
      const color = PAINT_COLORS[selectedColorId] || PAINT_COLORS.cyan;

      // Flicker during invulnerability frames
      if (invulnTimerMs > 0 && Math.floor(invulnTimerMs / 90) % 2 === 0) {
        ctx.save();
        ctx.globalAlpha = 0.45;
      } else {
        ctx.save();
      }

      // Converging Beat Ring around Brush!
      // Ring shrinks from 0.62*cellSize down to 0.32*cellSize as beatPhase approaches 1.0 (or 0.0)
      const remainingToBeat = 1 - beatPhase;
      const ringRadius = cellSize * (0.28 + remainingToBeat * 0.34);
      const inWindow = nearestDeltaMs <= level.goodWindowMs;

      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = inWindow ? '#34d399' : color.hex;
      ctx.lineWidth = inWindow ? 3.5 : 2;
      ctx.globalAlpha *= inWindow ? 0.95 : 0.62;
      ctx.stroke();
      ctx.globalAlpha = invulnTimerMs > 0 && Math.floor(invulnTimerMs / 90) % 2 === 0 ? 0.45 : 1;

      // Fever / Chroma Shield halo
      if (hasShield || isFever) {
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.39, 0, Math.PI * 2);
        ctx.strokeStyle = hasShield ? '#38bdf8' : '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Brush Body (stylized studio puck + nib)
      const bodyRadius = cellSize * 0.29;
      ctx.beginPath();
      ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = color.hex;
      ctx.stroke();

      // Inner Ink Core
      ctx.beginPath();
      ctx.arc(cx, cy, bodyRadius * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = color.hex;
      ctx.fill();

      // Specular highlight
      ctx.beginPath();
      ctx.arc(cx - bodyRadius * 0.24, cy - bodyRadius * 0.24, bodyRadius * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();

      ctx.restore();
    }

    _drawParticles(ctx, particles) {
      if (!particles || particles.length === 0) return;
      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFloatingTexts(ctx, floatingTexts) {
      if (!floatingTexts || floatingTexts.length === 0) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of floatingTexts) {
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = '800 16px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    _drawBeatTimeline(ctx, rect, beatPhase, nearestDeltaMs, level, selectedColorId, isFever) {
      const { x, y, w, h } = rect;
      const color = PAINT_COLORS[selectedColorId] || PAINT_COLORS.cyan;

      ctx.save();
      this._roundRect(ctx, x, y, w, h, 14);
      ctx.fillStyle = 'rgba(11, 18, 36, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const centerX = x + w / 2;
      const centerY = y + h / 2 + 4;
      const halfTravel = w * 0.42;

      // Guide track line
      ctx.beginPath();
      ctx.moveTo(x + 28, centerY);
      ctx.lineTo(x + w - 28, centerY);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Target Hit Zone in center
      const inWindow = nearestDeltaMs <= level.goodWindowMs;
      const isPerfect = nearestDeltaMs <= level.perfectWindowMs;
      ctx.beginPath();
      ctx.arc(centerX, centerY, isPerfect ? 18 : 15, 0, Math.PI * 2);
      ctx.fillStyle = inWindow ? 'rgba(52, 211, 153, 0.22)' : 'rgba(34, 211, 238, 0.1)';
      ctx.fill();
      ctx.strokeStyle = isPerfect ? '#34d399' : inWindow ? '#22d3ee' : 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = inWindow ? 3 : 2;
      ctx.stroke();

      // Twin symmetric beat notes converging from left & right toward center!
      const travelOffset = (1 - beatPhase) * halfTravel;
      const noteColor = isFever ? '#fbbf24' : color.hex;

      for (const sign of [-1, 1]) {
        const nx = centerX + sign * travelOffset;
        this._roundRect(ctx, nx - 5, centerY - 14, 10, 28, 5);
        ctx.fillStyle = noteColor;
        ctx.fill();
      }

      // Label at top of beat bar
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = inWindow ? '#34d399' : '#94a3b8';
      ctx.fillText(
        inWindow ? 'HIT NOW! (SPACE / TAP)' : `BEAT PULSE • ${level.bpm} BPM`,
        centerX,
        y + 15
      );

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
        return;
      }
      const rad = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }
  }

  global.BeatPainter = global.BeatPainter || {};
  global.BeatPainter.CanvasRenderer = CanvasRenderer;
})(window);
