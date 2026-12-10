(function (global) {
  'use strict';

  const PAINT_COLORS = {
    cyan: {
      id: 'cyan',
      name: 'Cyan Pulse',
      short: 'Cyan',
      hex: '#22d3ee',
      dark: '#0891b2',
      glow: 'rgba(34, 211, 238, 0.45)',
      keyHint: '1',
    },
    coral: {
      id: 'coral',
      name: 'Coral Beat',
      short: 'Coral',
      hex: '#fb7185',
      dark: '#e11d48',
      glow: 'rgba(251, 113, 133, 0.45)',
      keyHint: '2',
    },
    gold: {
      id: 'gold',
      name: 'Gold Synth',
      short: 'Gold',
      hex: '#fbbf24',
      dark: '#d97706',
      glow: 'rgba(251, 191, 36, 0.45)',
      keyHint: '3',
    },
  };

  function makeTargets(entries) {
    const map = {};
    for (const [row, col, colorId] of entries) {
      map[`${row},${col}`] = colorId;
    }
    return map;
  }

  const LEVELS = [
    {
      id: 1,
      code: 'LVL 01',
      title: 'Studio Warmup',
      subtitle: 'Training Stage • No Time Limit',
      difficulty: 'Introduction',
      description:
        'Learn the core Beat Painter flow without time pressure. Move your brush onto outlined tiles and strike Paint on the beat pulse.',
      gridSize: 5,
      playerStart: { row: 2, col: 2 },
      bpm: 86,
      perfectWindowMs: 115,
      goodWindowMs: 225,
      timeLimitSec: null,
      maxHearts: 5,
      palette: ['cyan'],
      feverThreshold: 4,
      patternName: 'Neon Diamond',
      musicMood: 'chill',
      targetTiles: makeTargets([
        [0, 2, 'cyan'],
        [1, 1, 'cyan'],
        [1, 3, 'cyan'],
        [2, 0, 'cyan'],
        [2, 4, 'cyan'],
        [3, 1, 'cyan'],
        [3, 3, 'cyan'],
        [4, 2, 'cyan'],
      ]),
      blockers: [],
      tips: [
        'Move with WASD / Arrow Keys (or tap a tile).',
        'Wait for the ring to tighten around your brush, then press SPACE or PAINT!',
        'Complete all 8 outlined Cyan tiles to finish the Neon Diamond.',
      ],
    },
    {
      id: 2,
      code: 'LVL 02',
      title: 'Pulse Corridor',
      subtitle: 'Dual Ink • Moving Patrol Blockers',
      difficulty: 'Intermediate',
      description:
        'Tempo accelerates to 108 BPM with a tighter rhythm window, two ink colors, an 80-second timer, and patrol blockers crossing the studio.',
      gridSize: 6,
      playerStart: { row: 5, col: 0 },
      bpm: 108,
      perfectWindowMs: 90,
      goodWindowMs: 175,
      timeLimitSec: 80,
      maxHearts: 4,
      palette: ['cyan', 'coral'],
      feverThreshold: 4,
      patternName: 'Resonance Crest',
      musicMood: 'groove',
      targetTiles: makeTargets([
        [0, 1, 'cyan'],
        [0, 2, 'coral'],
        [0, 3, 'coral'],
        [0, 4, 'cyan'],
        [1, 1, 'coral'],
        [1, 4, 'coral'],
        [2, 0, 'cyan'],
        [2, 5, 'cyan'],
        [3, 0, 'cyan'],
        [3, 5, 'cyan'],
        [4, 1, 'coral'],
        [4, 4, 'coral'],
        [5, 2, 'cyan'],
        [5, 3, 'cyan'],
      ]),
      blockers: [
        {
          id: 'sweeper-alpha',
          name: 'Sweeper Alpha',
          kind: 'patrol',
          erasesPaint: false,
          mode: 'pingpong',
          stepEveryBeats: 1,
          startIndex: 0,
          startDir: 1,
          color: '#f43f5e',
          path: [
            { row: 2, col: 1 },
            { row: 2, col: 2 },
            { row: 2, col: 3 },
            { row: 2, col: 4 },
          ],
        },
        {
          id: 'sweeper-beta',
          name: 'Sweeper Beta',
          kind: 'patrol',
          erasesPaint: false,
          mode: 'loop',
          stepEveryBeats: 1,
          startIndex: 0,
          startDir: 1,
          color: '#fb7185',
          path: [
            { row: 3, col: 2 },
            { row: 3, col: 3 },
            { row: 4, col: 3 },
            { row: 4, col: 2 },
          ],
        },
      ],
      tips: [
        'Press 1 / 2 or click swatches to switch between Cyan and Coral.',
        'Watch the dashed patrol tracks and time your crossings cleanly!',
        'Build a 4-beat streak for Fever Mode (2× Score + Chroma Shield).',
      ],
    },
    {
      id: 3,
      code: 'LVL 03',
      title: 'Chroma Finale',
      subtitle: 'Tri-Color • Patrols & Eraser Drone',
      difficulty: 'Advanced',
      description:
        'Master 124 BPM across a 7×7 grid with three colors, twin patrol gates, and a Washer Drone that erases painted tiles in its path.',
      gridSize: 7,
      playerStart: { row: 6, col: 3 },
      bpm: 124,
      perfectWindowMs: 75,
      goodWindowMs: 145,
      timeLimitSec: 95,
      maxHearts: 3,
      palette: ['cyan', 'coral', 'gold'],
      feverThreshold: 5,
      patternName: 'Solar Starburst',
      musicMood: 'finale',
      targetTiles: makeTargets([
        // Cyan outer accents (8)
        [0, 2, 'cyan'],
        [0, 4, 'cyan'],
        [2, 0, 'cyan'],
        [2, 6, 'cyan'],
        [4, 0, 'cyan'],
        [4, 6, 'cyan'],
        [6, 2, 'cyan'],
        [6, 4, 'cyan'],
        // Coral inner corners (4)
        [1, 1, 'coral'],
        [1, 5, 'coral'],
        [5, 1, 'coral'],
        [5, 5, 'coral'],
        // Gold core star (5)
        [1, 3, 'gold'],
        [3, 1, 'gold'],
        [3, 3, 'gold'],
        [3, 5, 'gold'],
        [5, 3, 'gold'],
      ]),
      blockers: [
        {
          id: 'gate-north',
          name: 'Pulse Gate North',
          kind: 'patrol',
          erasesPaint: false,
          mode: 'pingpong',
          stepEveryBeats: 1,
          startIndex: 0,
          startDir: 1,
          color: '#f43f5e',
          path: [
            { row: 2, col: 1 },
            { row: 2, col: 2 },
            { row: 2, col: 3 },
            { row: 2, col: 4 },
            { row: 2, col: 5 },
          ],
        },
        {
          id: 'gate-south',
          name: 'Pulse Gate South',
          kind: 'patrol',
          erasesPaint: false,
          mode: 'pingpong',
          stepEveryBeats: 1,
          startIndex: 4,
          startDir: -1,
          color: '#f43f5e',
          path: [
            { row: 4, col: 1 },
            { row: 4, col: 2 },
            { row: 4, col: 3 },
            { row: 4, col: 4 },
            { row: 4, col: 5 },
          ],
        },
        {
          id: 'washer-core',
          name: 'Washer Drone',
          kind: 'eraser',
          erasesPaint: true,
          mode: 'pingpong',
          stepEveryBeats: 2,
          startIndex: 0,
          startDir: 1,
          color: '#a855f7',
          path: [
            { row: 3, col: 2 },
            { row: 3, col: 3 },
            { row: 3, col: 4 },
          ],
        },
      ],
      tips: [
        'Use keys 1 (Cyan), 2 (Coral), and 3 (Gold) to switch colors rapidly.',
        'The purple Washer Drone moves every 2 beats across the center and erases painted tiles!',
        'Hit 5 consecutive beats for Fever Shield to absorb one drone hit.',
      ],
    },
  ];

  function getLevelById(id) {
    return LEVELS.find((lvl) => lvl.id === Number(id)) || LEVELS[0];
  }

  global.BeatPainter = global.BeatPainter || {};
  global.BeatPainter.PAINT_COLORS = PAINT_COLORS;
  global.BeatPainter.LEVELS = LEVELS;
  global.BeatPainter.getLevelById = getLevelById;
})(window);
