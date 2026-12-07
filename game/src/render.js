// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The pitch is striped grass with white lines, two goals with nets and a crowd in the
// stands; players are shirt-coloured discs with numbers, the ball has a shadow. Text that
// holds a number is rebuilt only when the number changes, so a frame allocates nothing.

import { FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { PHASE_FULL, PHASE_GOAL, PHASE_HALF, PHASE_KICKOFF } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HALF = 'half';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const STRIPES = 12;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas, crowdSeed) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const clockLabel = cachedLabel('');
  const shotsLabel = cachedLabel('Shots ');
  const bestLabel = cachedLabel('Best result: ');
  const fonts = new Map();

  // The crowd: fixed seats in the stands, each a deterministic speck of colour, so the stands
  // look the same every visit but the people do not move between frames.
  const crowd = [];
  {
    let a = (crowdSeed | 0) || 12345;
    const rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const colours = ['#f2c94c', '#e23b3b', '#2f7fe0', '#f5f5f0', '#7ed957', '#ff8a3d', '#c77dff', '#4fc3f7'];
    for (let row = 0; row < 4; row += 1) {
      for (let x = PITCH.left + 8; x < PITCH.right - 8; x += 14) {
        crowd.push({
          x, y: 34 + row * 18 + rnd() * 6, colour: colours[Math.floor(rnd() * colours.length)],
          phase: rnd() * Math.PI * 2, top: true,
        });
        crowd.push({
          x, y: FIELD.height - 52 + row * 14 + rnd() * 6, colour: colours[Math.floor(rnd() * colours.length)],
          phase: rnd() * Math.PI * 2, top: false,
        });
      }
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, PITCH.top);
    context.fillRect(0, PITCH.bottom, FIELD.width, FIELD.height - PITCH.bottom);
    // Advertising boards along the touchlines.
    context.fillStyle = '#1d2c40';
    context.fillRect(0, PITCH.top - 14, FIELD.width, 14);
    context.fillRect(0, PITCH.bottom, FIELD.width, 14);
    context.fillStyle = PALETTE.gold;
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'left';
    context.fillText('STRIKER SHOWDOWN', 16, PITCH.top - 3);
    context.textAlign = 'right';
    context.fillText('MAKE.FUN CUP  •  NO REAL TEAMS, JUST FOOTBALL', FIELD.width - 16, PITCH.top - 3);
    // The crowd bounces when a goal goes in.
    const bounce = state.crowdExcite > 0 ? Math.sin(performance.now() / 90) * 5 * state.crowdExcite : 0;
    for (const fan of crowd) {
      context.fillStyle = fan.colour;
      context.beginPath();
      context.arc(fan.x, fan.y + (state.crowdExcite > 0 ? bounce * (0.5 + 0.5 * Math.sin(fan.phase)) : 0), 3.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    const stripeW = (PITCH.right - PITCH.left) / STRIPES;
    for (let i = 0; i < STRIPES; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    const cx = (PITCH.left + PITCH.right) / 2;
    const cy = (PITCH.top + PITCH.bottom) / 2;
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    // Boundary, halfway line and centre circle.
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    context.beginPath();
    context.moveTo(cx, PITCH.top);
    context.lineTo(cx, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc(cx, cy, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(cx, cy, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes and spots, both ends.
    for (const side of [-1, 1]) {
      const gx = side < 0 ? PITCH.left : PITCH.right;
      const dir = -side;
      const boxW = 150;
      const boxH = 300;
      const sixW = 62;
      const sixH = 170;
      context.strokeRect(
        side < 0 ? gx : gx - boxW, cy - boxH / 2, boxW, boxH,
      );
      context.strokeRect(
        side < 0 ? gx : gx - sixW, cy - sixH / 2, sixW, sixH,
      );
      context.beginPath();
      context.arc(gx + dir * 108, cy, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs (quarter circles inside the pitch).
      const cornerX = side < 0 ? PITCH.left : PITCH.right;
      const cornerAngles = {
        top: side < 0 ? [0, Math.PI / 2] : [Math.PI / 2, Math.PI],
        bottom: side < 0 ? [-Math.PI / 2, 0] : [Math.PI, Math.PI * 1.5],
      };
      for (const [edge, cornerY] of [['top', PITCH.top], ['bottom', PITCH.bottom]]) {
        const [start, end] = cornerAngles[edge];
        context.beginPath();
        context.arc(cornerX, cornerY, 16, start, end);
        context.stroke();
      }
    }
  }

  function drawGoals() {
    const cy = (PITCH.top + PITCH.bottom) / 2;
    for (const side of [-1, 1]) {
      const gx = side < 0 ? PITCH.left : PITCH.right;
      const x0 = side < 0 ? gx - GOAL.depth : gx;
      // Net: a pale box behind the line with a mesh.
      context.fillStyle = 'rgba(255,255,255,0.14)';
      context.fillRect(x0, cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 1;
      for (let x = x0; x <= x0 + GOAL.depth; x += 10) {
        context.beginPath();
        context.moveTo(x, cy - GOAL.mouth / 2);
        context.lineTo(x, cy + GOAL.mouth / 2);
        context.stroke();
      }
      for (let y = cy - GOAL.mouth / 2; y <= cy + GOAL.mouth / 2; y += 10) {
        context.beginPath();
        context.moveTo(x0, y);
        context.lineTo(x0 + GOAL.depth, y);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(gx, cy - GOAL.mouth / 2);
      context.lineTo(gx, cy + GOAL.mouth / 2);
      context.stroke();
    }
  }

  function drawPlayers(state, screen) {
    const controlled = state.controlled;
    for (const player of state.players) {
      const team = TEAMS[player.team];
      const isKeeper = player.role === 'gk';
      const shirt = isKeeper ? team.keeper : team.shirt;
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.28)';
      context.beginPath();
      context.ellipse(player.x + 2, player.y + PLAYER.radius * 0.8, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
      context.fill();
      // Controlled-player ring and marker.
      if (player === controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(player.x, player.y - PLAYER.radius - 16);
        context.lineTo(player.x - 7, player.y - PLAYER.radius - 26);
        context.lineTo(player.x + 7, player.y - PLAYER.radius - 26);
        context.closePath();
        context.fill();
      }
      // Body.
      context.fillStyle = shirt;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.45)';
      context.lineWidth = 2;
      context.stroke();
      // Facing tick and shirt number.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.lineTo(player.x + player.facing * (PLAYER.radius + 4), player.y);
      context.stroke();
      text(String(player.num), player.x, player.y + 5, 14, '#ffffff', 'center', 'bold');
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(ball.x + 3, ball.y + 7, 10, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#222';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(ball.x - 2, ball.y - 2, 2.4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x + 3.5, ball.y + 3, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  function drawShotPower(state) {
    if (state.charge <= 0 || !state.ball.owner || state.ball.owner.team !== 0) return;
    const w = 190;
    const h = 12;
    const x = (FIELD.width - w) / 2;
    const y = PITCH.bottom - 34;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 4, y - 4, w + 8, h + 8);
    context.fillStyle = '#222';
    context.fillRect(x, y, w, h);
    context.fillStyle = state.charge > 0.75 ? '#e23b3b' : PALETTE.gold;
    context.fillRect(x, y, w * state.charge, h);
    text('SHOT POWER', FIELD.width / 2, y - 8, 13, PALETTE.text, 'center', 'bold');
  }

  function drawHud(state, clockText) {
    // Scoreboard bar across the top of the stands.
    context.fillStyle = 'rgba(13, 20, 32, 0.92)';
    context.fillRect(FIELD.width / 2 - 330, 8, 660, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(FIELD.width / 2 - 330, 8, 660, 64);
    const cx = FIELD.width / 2;
    text(TEAMS[0].name, cx - 318, 42, 20, TEAMS[0].shirt, 'left', 'bold');
    text(TEAMS[1].name, cx + 318, 42, 20, TEAMS[1].shirt, 'right', 'bold');
    text(scoreLabel(`${state.score[0]}  –  ${state.score[1]}`), cx, 44, 34, PALETTE.text, 'center', 'bold');
    text(clockLabel(clockText), cx, 20, 14, PALETTE.muted, 'center');
    text(state.half === 1 ? '1st HALF' : '2nd HALF', cx - 118, 20, 14, PALETTE.muted, 'center');
    text(shotsLabel(`${state.shots[0]} – ${state.shots[1]}`), cx + 118, 20, 14, PALETTE.muted, 'center');
    // Controls hint on a dark strip so the crowd never shows through the text.
    context.fillStyle = 'rgba(13, 20, 32, 0.92)';
    context.fillRect(0, FIELD.height - 24, FIELD.width, 24);
    text('WASD/arrows move  •  hold SPACE to shoot  •  X or click to pass  •  SHIFT sprint  •  P pause  •  M mute',
      FIELD.width / 2, FIELD.height - 8, 13, PALETTE.muted, 'center');
  }

  function drawBanner(state) {
    const banner = state.banner;
    if (!banner || state.phase === PHASE_HALF) return;
    const alpha = Math.min(1, banner.timer > 0 ? banner.timer : 1);
    context.save();
    context.globalAlpha = Math.max(0.25, alpha);
    context.textBaseline = 'alphabetic';
    context.fillStyle = 'rgba(0,0,0,0.45)';
    context.fillRect(0, FIELD.height / 2 - 92, FIELD.width, 150);
    if (banner.text === 'GOAL!') {
      text('GOAL!', FIELD.width / 2, FIELD.height / 2 + 6, 96, PALETTE.banner, 'center', 'bold');
      text(banner.sub, FIELD.width / 2, FIELD.height / 2 + 48, 26, PALETTE.text, 'center');
    } else {
      text(banner.text, FIELD.width / 2, FIELD.height / 2 - 6, 54, PALETTE.text, 'center', 'bold');
      if (banner.sub) text(banner.sub, FIELD.width / 2, FIELD.height / 2 + 38, 22, PALETTE.muted, 'center');
    }
    context.restore();
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Crimson Foxes vs Azure Wolves — five-a-side, two 90-second halves.',
    'You control the Fox with the gold ring — it switches to the Fox nearest the ball.',
    'Move with WASD or arrows. Hold SPACE to charge a shot, release to fire.',
    'Press X or click the pitch to pass. SHIFT sprints. Tackles happen automatically.',
    'Score more than the Wolves before the final whistle.',
    '',
  ];
  const PAUSED_LINES = ['The match waits for you.'];
  const HALF_LINES = ['', ''];

  /** Paint one frame: stands, pitch, players, ball, HUD, then a panel for the screen. */
  function draw(state, screen, clockText, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch();
    drawGoals();
    drawPlayers(state, screen);
    drawBall(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('STRIKER SHOWDOWN', TITLE_LINES, 'Press Space or click to kick off');
      return;
    }
    drawHud(state, clockText);
    drawShotPower(state);
    if (state.phase === PHASE_GOAL || state.phase === PHASE_KICKOFF) drawBanner(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_HALF) {
      HALF_LINES[0] = `${TEAMS[0].name} ${state.score[0]}  –  ${state.score[1]} ${TEAMS[1].name}`;
      HALF_LINES[1] = 'Ends swapped for the second half.';
      drawPanel('Half-time', HALF_LINES, 'Press Space to start the second half');
    } else if (screen === SCREEN_OVER) {
      const [home, away] = state.score;
      const result = home > away ? 'You win the cup!' : home < away ? 'The Wolves take it.' : 'Honours even — a draw.';
      const totalShots = state.shots[0] + state.shots[1];
      const poss = totalShots === 0 ? 50 : state.possessionSeconds[0] / Math.max(1, state.possessionSeconds[0] + state.possessionSeconds[1]);
      const lines = [
        result,
        `${TEAMS[0].name} ${home}  –  ${away} ${TEAMS[1].name}`,
        `Shots ${state.shots[0]} – ${state.shots[1]}   •   Saves ${state.saves[0]} – ${state.saves[1]}`,
        `Possession ${Math.round(poss * 100)}% Foxes`,
        bestLabel(best),
      ];
      drawPanel('Full-time', lines, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert a client (mouse) point to logical playfield coordinates. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x) / view.scale,
        y: (clientY - rect.top - view.y) / view.scale,
      };
    },
  };
}
