// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// "Striker Showdown": 5-a-side arcade soccer — Crimson Foxes (red, you) vs Azure Wolves
// (blue), two 90-second halves, first to the final whistle wins.

export const FIELD = { width: 1280, height: 720 };

// The pitch itself, with stands drawn in the margin around it.
export const PITCH = { left: 96, top: 118, right: 1184, bottom: 652 };
export const GOAL = { mouth: 150, depth: 30 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Real seconds in one half. The clock shows match minutes: each real second is 30 match-seconds. */
export const HALF_SECONDS = 90;

/** How long the GOAL! banner (and the crowd's roar) lasts before the next kickoff. */
export const GOAL_BANNER_SECONDS = 2.6;

export const PLAYER = {
  radius: 15,
  /** Outfield top speed; sprinting is faster but the ball carrier is a touch slower. */
  speed: 235,
  sprint: 325,
  dribbleFactor: 0.92,
  accel: 1900,
  /** A player can trap a ball travelling slower than this (px/s). Shots are faster. */
  trapSpeed: 320,
  /** How close a player must be to trap a loose ball. */
  trapRadius: 20,
  /** How close a defender must be to try a tackle, and the steal chance per second. */
  tackleRadius: 19,
  tacklePerSecond: 1.6,
  /** Seconds after kicking before the same player can trap the ball again. */
  kickCooldown: 0.35,
};

export const BALL = {
  radius: 9,
  /** Rolling friction: velocity decays by this factor every second. */
  friction: 1.15,
  /** Bounce off the pitch walls keeps this much speed. */
  wallBounce: 0.65,
  /** A shot's speed at full charge; a tap shot is much softer. */
  shotMin: 520,
  shotMax: 980,
  /** A pass travels just under the trap speed so a teammate can take it first time. */
  passSpeed: 300,
};

/** How long Space must be held for a full-power shot. */
export const SHOT_CHARGE_SECONDS = 0.8;

export const AI = {
  /** Opponents shoot from inside this range of the goal (px). */
  shootRange: 300,
  /** Shots per second an AI carrier considers pulling the trigger when in range. */
  shootEagerness: 1.4,
  /** Aim error (px) on an AI shot: bigger means more shots go wide or at the keeper. */
  aimError: 46,
  /** How fast the AI moves relative to a human player (1 = just as fast). */
  speedFactor: 0.94,
  /** A goalkeeper only leaves his line to chase a ball this close to goal. */
  keeperRushRange: 210,
};

export const TEAMS = [
  {
    name: 'Crimson Foxes',
    short: 'FOX',
    shirt: '#e23b3b',
    trim: '#ffffff',
    keeper: '#f7b731',
    attack: 1, // attacks the right-hand goal in the first half
  },
  {
    name: 'Azure Wolves',
    short: 'WOL',
    shirt: '#2f7fe0',
    trim: '#ffffff',
    keeper: '#9b59b6',
    attack: -1,
  },
];

export const PALETTE = {
  backdrop: '#0d1420',
  stand: '#16202f',
  grassA: '#3da33d',
  grassB: '#379637',
  line: 'rgba(255,255,255,0.92)',
  goalNet: 'rgba(255,255,255,0.85)',
  ball: '#f5f5f0',
  panel: 'rgba(13, 20, 32, 0.94)',
  panelEdge: '#f2c94c',
  text: '#eef1f5',
  muted: '#aab4c4',
  gold: '#f2c94c',
  banner: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest Foxes win) is kept between visits (this browser only). */
export const BEST_KEY = 'striker-showdown.best';
