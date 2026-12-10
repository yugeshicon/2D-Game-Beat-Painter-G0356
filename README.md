# G0356 : Beat Painter

## 1. Project Overview

Beat Painter is a browser-based 2D rhythm painting game. Players move a brush across a grid, select the correct ink colour, and paint target tiles in time with the beat. Accurate timing builds combos, increases scores, and activates Fever Mode.

## 2. Game Levels

| Level | Name | Difficulty |
|---|---|---|
| 1 | Studio Warmup | Introduction |
| 2 | Pulse Corridor | Intermediate |
| 3 | Chroma Finale | Advanced |

## 3. Main Features

- Beat-synchronised tile painting.
- Three levels with increasing difficulty.
- Multiple paint colours and colour selection.
- Moving patrol blockers and an eraser drone.
- Perfect and Good timing judgments.
- Combo scoring and Fever Mode.
- Health, timer, score, and progress tracking.
- Responsive keyboard, mouse, and touch controls.
- Pause, restart, and level selection.
- Automatic progress saving using Local Storage.

## 4. Game Controls

| Key / Input | Action |
|---|---|
| W / ↑ | Move Up |
| S / ↓ | Move Down |
| A / ← | Move Left |
| D / → | Move Right |
| SPACE / ENTER / J | Paint Current Tile |
| 1 / 2 / 3 | Select Paint Colour |
| Q | Previous Colour |
| E / TAB | Next Colour |
| P / ESC | Pause Game |
| R | Restart Level |
| M | Mute / Unmute Audio |

**Mouse:** Click a grid tile to move and click the current tile or beat bar to paint.

**Mobile:** Use the on-screen directional pad, Paint button, and Colour button.

## 5. Technologies Used

- HTML5
- CSS3
- JavaScript
- HTML5 Canvas API
- Web Audio API
- Browser Local Storage

## 6. Project Structure

```text
G0356 - Beat Painter/
│
├── index.html
│
├── styles/
│   ├── tokens.css
│   ├── base.css
│   ├── screens.css
│   └── game.css
│
├── src/
│   ├── levels.js
│   ├── state.js
│   ├── audio.js
│   ├── renderer.js
│   ├── engine.js
│   ├── input.js
│   ├── ui.js
│   └── main.js
│
└── README.md
```

## 7. How to Run

1. Download or clone the project.
2. Extract the project folder.
3. Open the folder in Visual Studio Code.
4. Run `index.html` using the Live Server extension.
5. The game will open in your browser.

## 8. Progress Saving

Player progress is automatically saved using browser Local Storage, including unlocked levels, completion status, best scores, accuracy, stars, audio preferences, and beat calibration settings.

**Note:** Clearing browser site data may delete saved progress.

## 9. Project Information

| Category | Details |
|---|---|
| Project Name | Beat Painter |
| Project Code | G0356 |
| Game Type | 2D Rhythm Painting Game |
| Number of Levels | 3 |
| Platform | Web Browser |
| Technologies | HTML, CSS, JavaScript |

---

*Find the rhythm. Choose your colour. Paint every beat.*