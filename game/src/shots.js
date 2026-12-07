// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot that drives the
// human's Fox like a player would — chase the ball, dribble at goal, shoot in range — so the
// frame is what a real game looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { PHASE_FULL, PHASE_HALF, PHASE_PLAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
/** Upper bound on the steps the end scene simulates (a full match is 180 seconds). */
const END_LIMIT_SECONDS = 400;

function autopilot(world) {
  const state = world.state;
  const controlled = state.controlled;
  const ball = state.ball;
  const move = { x: 0, y: 0 };
  let shot = null;
  let pass = null;
  if (!controlled) return { move, sprint: false, shot, pass, charge: 0 };
  const goalX = world.goalLineX(0);
  const cy = world.centreY();
  const dBall = Math.hypot(ball.x - controlled.x, ball.y - controlled.y);
  if (ball.owner === controlled) {
    // Dribble at goal; shoot once inside range, aiming at a corner.
    const dGoal = Math.hypot(goalX - controlled.x, cy - controlled.y);
    if (dGoal < 270) {
      shot = 0.8;
      move.y = controlled.y < cy ? 1 : -1;
    } else {
      move.x = goalX > controlled.x ? 1 : -1;
      move.y = Math.abs(cy - controlled.y) > 30 ? (cy > controlled.y ? 1 : -1) : 0;
    }
    return { move, sprint: dGoal > 320, shot, pass, charge: shot ? 0.8 : 0 };
  }
  if (ball.owner && ball.owner.team === 0) {
    // Support run: get goal-side of the carrier.
    move.x = goalX > controlled.x ? 1 : -1;
    move.y = ball.y > controlled.y ? 1 : -1;
    return { move, sprint: false, shot, pass, charge: 0 };
  }
  // Chase the ball; if it is loose and close, the trap will pick it up.
  move.x = dBall > 12 ? (ball.x > controlled.x ? 1 : -1) : 0;
  move.y = dBall > 12 ? (ball.y > controlled.y ? 1 : -1) : 0;
  return { move, sprint: dBall > 220, shot, pass, charge: 0 };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Title: let the two teams knock the ball about behind the panel for a few seconds.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: '' };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(world));
    }
    // Do not freeze the frame on a kickoff banner: play on until the ball is live again.
    for (let index = 0; index < 6 / STEP && world.state.banner; index += 1) {
      world.step(STEP, autopilot(world));
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  // End: play the whole match out with the autopilot until the final whistle, starting the
  // second half when half-time arrives (the autopilot never presses Space itself).
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (world.state.phase === PHASE_HALF) world.startSecondHalf();
    world.step(STEP, autopilot(world));
    if (world.state.phase === PHASE_FULL) break;
  }
  const best = world.state.score[0] > world.state.score[1]
    ? `Foxes ${world.state.score[0]}–${world.state.score[1]} Wolves`
    : '';
  return { screen: SCREEN_OVER, best };
}
