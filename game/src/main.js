// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// match moves between six screens: title, play, paused, half-time, goal (a banner over play)
// and full-time.
//
// ?seed=N fixes the crowd and the AI's dice. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_KICK, EVENT_PASS, EVENT_SAVE, EVENT_WHISTLE, PHASE_FULL, PHASE_HALF } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS_KEY, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_HALF, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.matchClock(), scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    audio.click();
    input.clearShot();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kickoff. Crimson Foxes versus Azure Wolves.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const [home, away] = world.state.score;
    if (home > away) {
      const result = `Foxes ${home}–${away} Wolves`;
      if (result !== best) {
        best = result;
        saveBest(best);
      }
    }
    announce(`Full-time. Foxes ${home}, Wolves ${away}.`);
  }

  function react(events) {
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_GOAL) {
      audio.cheer();
      const scorer = world.state.goalScorer;
      announce(`Goal! ${scorer === 0 ? 'Crimson Foxes' : 'Azure Wolves'} score. ${world.state.score[0]}–${world.state.score[1]}.`);
    }
    if (events & EVENT_HALF) {
      audio.whistle();
      screen = SCREEN_HALF;
      announce(`Half-time. Foxes ${world.state.score[0]}, Wolves ${world.state.score[1]}.`);
    }
    if (events & EVENT_FULL) {
      audio.whistle(true);
      endMatch();
    } else if (events & EVENT_WHISTLE) {
      audio.whistle();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startMatch();
      else if (screen === SCREEN_HALF) {
        audio.whistle();
        world.startSecondHalf();
        screen = SCREEN_PLAY;
        announce('Second half. Kickoff.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    // Build this frame's control from the held keys and the one-shot presses.
    const move = input.move();
    const charge = input.chargeStep();
    const shotPower = input.takeShot();
    const clickPass = input.takeClickPass();
    const actions = input.takeActions();
    const pass = clickPass !== null ? clickPass : (actions & ACTION_PASS_KEY ? 'auto' : null);
    const ctrl = {
      move,
      sprint: input.sprint(),
      shot: shotPower,
      pass,
      charge: charge ?? 0,
    };
    const events = world.step(STEP, ctrl);
    react(events);
    if (world.state.phase === PHASE_FULL && screen === SCREEN_PLAY) endMatch();
    if (world.state.phase === PHASE_HALF && screen === SCREEN_PLAY) screen = SCREEN_HALF;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // Attract mode: the two teams play behind the title panel.
      while (accumulator >= STEP) {
        world.step(STEP, null, true);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, world.matchClock(), best);
  }

  // Leaving the tab pauses a running match rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Striker Showdown. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
