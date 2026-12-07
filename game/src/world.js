// The match itself, with no drawing and no browser in it: two 5-a-side teams, a ball with
// friction and wall bounces, possession, tackling, passing and shooting, goalkeepers, AI for
// both sides, the match clock, two halves, goals and kickoffs. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (whistles, cheers) without
// the world knowing about screens or sound.

import {
  AI, BALL, FIELD, GOAL, GOAL_BANNER_SECONDS, HALF_SECONDS, PITCH, PLAYER, TEAMS,
} from './config.js';

export const EVENT_KICK = 1;
export const EVENT_PASS = 2;
export const EVENT_GOAL = 4;
export const EVENT_HALF = 8;
export const EVENT_FULL = 16;
export const EVENT_SAVE = 32;
export const EVENT_WHISTLE = 64;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALF = 'half';
export const PHASE_FULL = 'full';

/** Formation spots for one team, as fractions of the pitch, facing `attack` (+1 right, -1 left). */
function formationSpots(attack) {
  const cx = (PITCH.left + PITCH.right) / 2;
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const half = (PITCH.right - PITCH.left) / 2;
  const span = (PITCH.bottom - PITCH.top) / 2;
  // Keeper, two defenders, two forwards — mirrored by the attack direction.
  return [
    { x: cx - attack * half * 0.86, y: cy, role: 'gk', num: 1 },
    { x: cx - attack * half * 0.48, y: cy - span * 0.52, role: 'df', num: 2 },
    { x: cx - attack * half * 0.48, y: cy + span * 0.52, role: 'df', num: 3 },
    { x: cx - attack * half * 0.08, y: cy - span * 0.42, role: 'fw', num: 9 },
    { x: cx - attack * half * 0.08, y: cy + span * 0.42, role: 'fw', num: 10 },
  ];
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    const spots = formationSpots(TEAMS[team].attack);
    for (const spot of spots) {
      players.push({
        team, role: spot.role, num: spot.num,
        x: spot.x, y: spot.y, vx: 0, vy: 0,
        homeX: spot.x, homeY: spot.y,
        facing: TEAMS[team].attack, kickCooldown: 0, speed: 0,
      });
    }
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: 0 };
  const state = {
    players, ball,
    score: [0, 0],
    shots: [0, 0],
    saves: [0, 0],
    possessionSeconds: [0, 0],
    half: 1,
    clock: 0, // real seconds elapsed in this half
    phase: PHASE_KICKOFF,
    phaseTimer: 1.2,
    kickoffTeam: 0,
    banner: null, // { text, sub, timer }
    goalScorer: null,
    crowdExcite: 0,
    controlled: null, // the red outfield player the human drives
    charge: 0, // shot charge shown on the HUD while Space is held
  };

  function goalLineX(team) {
    // The goal a team attacks: team 0 attacks right, team 1 attacks left.
    return TEAMS[team].attack > 0 ? PITCH.right : PITCH.left;
  }

  function ownGoalX(team) {
    return TEAMS[team].attack > 0 ? PITCH.left : PITCH.right;
  }

  function centreY() {
    return (PITCH.top + PITCH.bottom) / 2;
  }

  function resetPositions(kickoffTeam) {
    for (const player of players) {
      const spots = formationSpots(TEAMS[player.team].attack);
      const spot = spots.find((s) => s.num === player.num);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.homeX = spot.x;
      player.homeY = spot.y;
      player.facing = TEAMS[player.team].attack;
      player.kickCooldown = 0;
    }
    ball.x = (PITCH.left + PITCH.right) / 2;
    ball.y = centreY();
    ball.vx = 0;
    ball.vy = 0;
    // The kicking team's number 10 takes the ball at the centre spot.
    ball.owner = players.find((p) => p.team === kickoffTeam && p.num === 10);
    ball.lastTouch = kickoffTeam;
    state.kickoffTeam = kickoffTeam;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 1.2;
    state.banner = { text: kickoffTeam === 0 ? 'Your kickoff!' : 'Wolves kick off', sub: 'First to the final whistle wins', timer: 1.2 };
    pickControlled();
  }

  function reset() {
    state.score = [0, 0];
    state.shots = [0, 0];
    state.saves = [0, 0];
    state.possessionSeconds = [0, 0];
    state.half = 1;
    state.clock = 0;
    state.goalScorer = null;
    state.crowdExcite = 0;
    state.charge = 0;
    resetPositions(0);
  }

  /** The human drives the red outfield player nearest the ball (the carrier, when red have it). */
  function pickControlled() {
    const carrier = ball.owner;
    if (carrier && carrier.team === 0) {
      state.controlled = carrier;
      return;
    }
    let best = null;
    let bestDist = Infinity;
    for (const player of players) {
      if (player.team !== 0 || player.role === 'gk') continue;
      const d = dist(player.x, player.y, ball.x, ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    state.controlled = best;
  }

  function movePlayer(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      player.vx *= Math.max(0, 1 - 8 * dt);
      player.vy *= Math.max(0, 1 - 8 * dt);
    } else {
      player.vx += (dx / d) * PLAYER.accel * dt;
      player.vy += (dy / d) * PLAYER.accel * dt;
      const v = Math.hypot(player.vx, player.vy);
      const max = speed;
      if (v > max) {
        player.vx = (player.vx / v) * max;
        player.vy = (player.vy / v) * max;
      }
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
    player.speed = Math.hypot(player.vx, player.vy);
    if (Math.abs(player.vx) > 20) player.facing = player.vx > 0 ? 1 : -1;
  }

  function kickBall(player, tx, ty, speed) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.owner = null;
    ball.lastTouch = player.team;
    player.kickCooldown = PLAYER.kickCooldown;
    return EVENT_KICK;
  }

  /** Shoot at the goal the player's team attacks; `aim` shifts the target up/down the mouth. */
  function shoot(player, power, aim) {
    const gx = goalLineX(player.team);
    const gy = clamp(centreY() + aim, centreY() - GOAL.mouth / 2 + 12, centreY() + GOAL.mouth / 2 - 12);
    state.shots[player.team] += 1;
    const speed = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power;
    return kickBall(player, gx, gy, speed);
  }

  /** Pass to the teammate best placed toward `target` (or the best forward option). */
  function pass(player, target) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      let score = -d * 0.4;
      if (target) {
        const tdx = target.x - player.x;
        const tdy = target.y - player.y;
        const td = Math.hypot(tdx, tdy) || 1;
        score += ((dx * tdx + dy * tdy) / (d * td)) * 260;
      } else {
        score += dx * TEAMS[player.team].attack * 0.35;
      }
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return 0;
    // Lead the receiver slightly so the ball arrives at their feet.
    const lead = 0.35;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    const events = kickBall(player, tx, ty, BALL.passSpeed);
    return events | EVENT_PASS;
  }

  function goalkeeperThink(player, dt) {
    const gx = ownGoalX(player.team);
    const mouthY = centreY();
    const lineX = gx + (TEAMS[player.team].attack > 0 ? 30 : -30);
    // A loose ball travelling at our goal: project where it crosses the line and get there.
    // The read is not perfect — a fast shot leaves the keeper a step behind.
    const towardGoal = ball.owner === null && ball.vx * TEAMS[player.team].attack < -50;
    if (towardGoal) {
      const speed = Math.hypot(ball.vx, ball.vy);
      const flight = Math.min(Math.abs((gx - ball.x) / (ball.vx || 1)), 1.2);
      const readError = (random() - 0.5) * 70 * (speed / BALL.shotMax);
      const py = clamp(
        ball.y + ball.vy * flight + readError,
        mouthY - GOAL.mouth / 2 - 10, mouthY + GOAL.mouth / 2 + 10,
      );
      movePlayer(player, lineX, py, PLAYER.speed * 1.2, dt);
      return;
    }
    const carrierClose = ball.owner !== null && ball.owner.team !== player.team
      && dist(ball.x, ball.y, gx, mouthY) < AI.keeperRushRange + 140;
    if (carrierClose) {
      // Rush out and smother: dive at the ball's path, not just its spot.
      const t = clamp(dist(ball.x, ball.y, gx, mouthY) / 700, 0, 0.6);
      movePlayer(player, ball.x + ball.vx * t, ball.y + ball.vy * t, PLAYER.speed * 1.15, dt);
      return;
    }
    // Hold the line, shuffle with the ball, stay goal-side of it.
    const ty = clamp(ball.y, mouthY - GOAL.mouth / 2 + 10, mouthY + GOAL.mouth / 2 - 10);
    movePlayer(player, lineX, ty, PLAYER.speed * 0.9, dt);
  }

  function outfieldThink(player, dt) {
    const team = player.team;
    const carrier = ball.owner;
    const myBall = carrier && carrier.team === team;
    const theirBall = carrier && carrier.team !== team;
    const attackX = goalLineX(team);
    const speed = PLAYER.speed * AI.speedFactor * (ball.owner === player ? PLAYER.dribbleFactor : 1);

    if (ball.owner === player) {
      // Dribble at goal; shoot when close, or the keeper is off his line and the angle is on.
      const dGoal = dist(player.x, player.y, attackX, centreY());
      const inRange = dGoal < AI.shootRange;
      if (inRange && random() < AI.shootEagerness * dt * 2.2) {
        const aim = (random() - 0.5) * 2 * AI.aimError + (random() < 0.5 ? -GOAL.mouth / 4 : GOAL.mouth / 4);
        return shoot(player, 0.55 + random() * 0.45, aim);
      }
      // Weave slightly so the run is not a straight line at the keeper.
      const weave = Math.sin(state.clock * 2 + player.num) * 40;
      movePlayer(player, attackX, centreY() + weave, speed, dt);
      return 0;
    }

    if (myBall) {
      // Support run: push upfield into the space ahead of the carrier, spread wide.
      const ahead = carrier.x + TEAMS[team].attack * 170;
      const lane = player.num === 9 ? -1 : 1;
      movePlayer(player, ahead, clamp(centreY() + lane * 150, PITCH.top + 40, PITCH.bottom - 40), speed, dt);
      return 0;
    }

    if (theirBall || ball.owner === null) {
      // Nearest outfield player presses the ball; the rest fall back to shape.
      let nearest = null;
      let nearestDist = Infinity;
      for (const mate of players) {
        if (mate.team !== team || mate.role === 'gk') continue;
        const d = dist(mate.x, mate.y, ball.x, ball.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = mate;
        }
      }
      if (player === nearest) {
        movePlayer(player, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, speed * 1.08, dt);
      } else {
        // Mark the space between the ball and our goal, goal-side.
        const gx = ownGoalX(team);
        const tx = player.homeX * 0.6 + ball.x * 0.4;
        const ty = player.homeY * 0.6 + ball.y * 0.4;
        movePlayer(player, clamp(tx, Math.min(gx, PITCH.right - 60), Math.max(gx, PITCH.left + 60)), ty, speed * 0.85, dt);
      }
      return 0;
    }
    return 0;
  }

  function aiStep(player, dt) {
    if (player.role === 'gk') goalkeeperThink(player, dt);
    else outfieldThink(player, dt);
  }

  /** A goalkeeper (or any player) parries a fast ball: deflect it away from goal. Only counts
      when the ball is actually travelling at the goal, and the keeper needs a beat to recover,
      so one shot cannot count as a dozen saves. */
  function trySave(player) {
    if (ball.owner !== null || player.kickCooldown > 0) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < BALL.trapSpeed) return 0;
    // The ball must be heading at this keeper's goal.
    if (ball.vx * TEAMS[player.team].attack > -50) return 0;
    if (dist(player.x, player.y, ball.x, ball.y) > PLAYER.trapRadius + 12) return 0;
    // Deflect: mostly back out, with a sideways bounce.
    ball.vx = -ball.vx * 0.45 + (random() - 0.5) * 160;
    ball.vy = -ball.vy * 0.45 + (random() - 0.5) * 320;
    ball.x += Math.sign(ball.vx || 1) * 4;
    ball.lastTouch = player.team;
    player.kickCooldown = 0.6;
    state.saves[player.team] += 1;
    return EVENT_SAVE;
  }

  function tryTrap(player) {
    if (ball.owner !== null || player.kickCooldown > 0) return false;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > PLAYER.trapSpeed) return false;
    if (dist(player.x, player.y, ball.x, ball.y) > PLAYER.trapRadius) return false;
    ball.owner = player;
    ball.vx = 0;
    ball.vy = 0;
    ball.lastTouch = player.team;
    return true;
  }

  function tryTackle(player, dt) {
    const carrier = ball.owner;
    if (!carrier || carrier.team === player.team) return false;
    if (dist(player.x, player.y, carrier.x, carrier.y) > PLAYER.tackleRadius) return false;
    if (random() > PLAYER.tacklePerSecond * dt) return false;
    // Won it: the ball pops loose in front of the tackler.
    ball.owner = null;
    ball.vx = (player.x - carrier.x) * 6 + (random() - 0.5) * 120;
    ball.vy = (player.y - carrier.y) * 6 + (random() - 0.5) * 120;
    ball.lastTouch = player.team;
    carrier.kickCooldown = PLAYER.kickCooldown;
    return true;
  }

  function stepBall(dt) {
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.facing * 13;
      ball.y = owner.y + owner.vy * 0.02;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      return 0;
    }
    ball.vx *= Math.max(0, 1 - BALL.friction * dt);
    ball.vy *= Math.max(0, 1 - BALL.friction * dt);
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const cy = centreY();
    // Top and bottom walls bounce; the goal lines bounce except inside the mouth, where it is a goal.
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
    } else if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
    }
    if (ball.x < PITCH.left + BALL.radius) {
      // Which team scores depends on who attacks which goal this half (ends swap at half-time).
      const scorerRight = TEAMS[0].attack > 0 ? 0 : 1;
      if (Math.abs(ball.y - cy) < GOAL.mouth / 2) return checkGoal(1 - scorerRight);
      ball.x = PITCH.left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    } else if (ball.x > PITCH.right - BALL.radius) {
      const scorerRight = TEAMS[0].attack > 0 ? 0 : 1;
      if (Math.abs(ball.y - cy) < GOAL.mouth / 2) return checkGoal(scorerRight);
      ball.x = PITCH.right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    }
    return 0;
  }

  function checkGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.goalScorer = scoringTeam;
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_BANNER_SECONDS;
    state.crowdExcite = 1;
    const name = TEAMS[scoringTeam].name;
    state.banner = {
      text: 'GOAL!',
      sub: `${name} score — ${state.score[0]} : ${state.score[1]}`,
      timer: GOAL_BANNER_SECONDS,
    };
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    return EVENT_GOAL;
  }

  function endHalf() {
    if (state.half === 1) {
      state.half = 2;
      state.clock = 0;
      // Swap ends: each team now attacks the other goal.
      for (const team of TEAMS) team.attack *= -1;
      resetPositions(1);
      state.phase = PHASE_HALF;
      state.phaseTimer = 0; // waits for the player to press Space
      state.banner = {
        text: 'Half-time',
        sub: `${TEAMS[0].name} ${state.score[0]} : ${state.score[1]} ${TEAMS[1].name} — ends swapped`,
        timer: 0,
      };
      return EVENT_HALF;
    }
    state.phase = PHASE_FULL;
    state.phaseTimer = 0;
    state.banner = null;
    return EVENT_FULL;
  }

  /**
   * One fixed step. `ctrl` is the human input for this step:
   * { move: {x,y}, sprint, shot (power 0..1 or null), pass (point or 'auto' or null), charge }.
   * With `attract` set, both teams are AI-driven and the clock does not run (title backdrop).
   */
  function step(dt, ctrl, attract = false) {
    let events = 0;
    if (state.banner && state.banner.timer > 0) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0 && state.phase === PHASE_GOAL) state.banner = null;
    }
    if (state.crowdExcite > 0) state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.35);

    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        state.banner = null;
        events |= EVENT_WHISTLE;
      }
    } else if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) resetPositions(state.goalScorer === 0 ? 1 : 0);
    } else if (state.phase === PHASE_PLAY && !attract) {
      state.clock += dt;
      if (ball.owner) state.possessionSeconds[ball.owner.team] += dt;
      if (state.clock >= HALF_SECONDS) {
        events |= endHalf();
        if (state.phase === PHASE_FULL) events |= EVENT_WHISTLE;
        else events |= EVENT_WHISTLE;
      }
    }

    if (state.phase !== PHASE_PLAY && !attract) return events;

    // Cooldowns tick down for everyone.
    for (const player of players) {
      if (player.kickCooldown > 0) player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    }

    pickControlled();
    const controlled = state.controlled;

    // The human drives the controlled player; everyone else (and the keeper) is AI.
    for (const player of players) {
      if (player === controlled && !attract) continue;
      const before = aiStep(player, dt);
      events |= before || 0;
    }
    if (!attract && controlled) {
      const move = ctrl?.move ?? { x: 0, y: 0 };
      const len = Math.hypot(move.x, move.y) || 1;
      const nx = move.x / len;
      const ny = move.y / len;
      const hasBall = ball.owner === controlled;
      let speed = ctrl?.sprint ? PLAYER.sprint : PLAYER.speed;
      if (hasBall) speed *= PLAYER.dribbleFactor;
      // Accelerate toward the input direction; ease off when the stick is centred.
      if (move.x !== 0 || move.y !== 0) {
        controlled.vx += nx * PLAYER.accel * dt;
        controlled.vy += ny * PLAYER.accel * dt;
        const v = Math.hypot(controlled.vx, controlled.vy);
        if (v > speed) {
          controlled.vx = (controlled.vx / v) * speed;
          controlled.vy = (controlled.vy / v) * speed;
        }
      } else {
        controlled.vx *= Math.max(0, 1 - 8 * dt);
        controlled.vy *= Math.max(0, 1 - 8 * dt);
      }
      controlled.x = clamp(controlled.x + controlled.vx * dt, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
      controlled.y = clamp(controlled.y + controlled.vy * dt, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
      controlled.speed = Math.hypot(controlled.vx, controlled.vy);
      if (Math.abs(controlled.vx) > 20) controlled.facing = controlled.vx > 0 ? 1 : -1;

      state.charge = ctrl?.charge ?? 0;
      if (ctrl?.shot !== null && ctrl?.shot !== undefined && hasBall) {
        const aim = move.y * 55;
        events |= shoot(controlled, ctrl.shot, aim);
      } else if (ctrl?.pass) {
        if (hasBall) events |= pass(controlled, ctrl.pass === 'auto' ? null : ctrl.pass);
      }
    }

    // Tackles, traps and saves resolve after everyone has moved.
    for (const player of players) {
      if (tryTackle(player, dt)) break;
    }
    for (const player of players) {
      if (tryTrap(player)) break;
    }
    for (const player of players) {
      if (player.role === 'gk') {
        events |= trySave(player);
      }
    }

    events |= stepBall(dt);
    return events;
  }

  /** Start the second half after the half-time panel. */
  function startSecondHalf() {
    if (state.phase !== PHASE_HALF) return;
    state.phase = PHASE_PLAY;
    state.banner = null;
  }

  reset();
  return {
    state, reset, step, startSecondHalf,
    goalLineX, ownGoalX, centreY,
    /** Match minutes for the HUD clock (each real second is 30 match-seconds). */
    matchClock() {
      const total = state.clock * 30;
      const minutes = Math.floor(total / 60);
      const seconds = Math.floor(total % 60);
      return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    },
  };
}
