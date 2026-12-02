// EMBERLINE CIRCUIT — game loop and state machine.
// Title -> countdown -> race -> finished, with pause and instant restart.
// ?shot=start|play|overtake|end stages a deterministic scene for screenshots.
import { CAMERA, COUNTDOWN_STEP, FINISH_HOLD, GAME_TITLE, GO_HOLD, TOTAL_LAPS, VIEW, WORLD } from './config.js';
import { buildTrack } from './track.js';
import { createCars, driveAI, positionOf, raceDecided, rankCars, resolveCollisions } from './cars.js';
import { stepCar } from './physics.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, fmtTime } from './render.js';
import { stageShot } from './shots.js';
import { makeRng } from './random.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

/** A fresh race: new grid, zeroed clocks, empty track. */
export function createGame(seedValue) {
  const track = buildTrack();
  const cars = createCars(track);
  const player = cars.find((c) => c.player);
  return {
    track, cars, player,
    screen: 'title',
    countdown: COUNTDOWN_STEP * 3,
    raceTime: 0,
    now: 0,
    dt: 1 / 60,
    particles: [],
    skidMarks: [],
    camera: { x: WORLD.width / 2, y: WORLD.height / 2 },
    banner: null,
    finishTimer: 0,
    fanfarePlayed: false,
    seed: seedValue,
    rng: makeRng(seedValue),
  };
}

const state = createGame(seed);

// Debug/test handle: lets a play-test read the race (screen, lap, speed) without
// changing how the game plays. Harmless in normal play.
window.__emberline = state;

function resetRace() {
  const fresh = createGame(seed);
  Object.assign(state, fresh);
  state.screen = 'countdown';
  state.countdown = COUNTDOWN_STEP * 3;
}

function startRace() {
  audio.unlock();
  resetRace();
}

function showBanner(text, seconds) {
  state.banner = { text, until: state.now + seconds };
}

function spawnSparks(x, y, n, rng) {
  for (let i = 0; i < n; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    const sp = rng.range(60, 260);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: rng.range(0.25, 0.6), max: 0.6,
      size: rng.range(1.5, 3.5), color: '#ffb347',
    });
  }
}

/** Turn physics events into particles, sounds, banners and skid marks. */
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'spark') spawnSparks(ev.x, ev.y, ev.n, state.rng);
    else if (ev.type === 'skid') {
      const back = { x: ev.x - Math.cos(ev.angle) * 22, y: ev.y - Math.sin(ev.angle) * 22 };
      state.skidMarks.push({ x1: back.x, y1: back.y, x2: ev.x, y2: ev.y });
      if (state.skidMarks.length > 500) state.skidMarks.splice(0, state.skidMarks.length - 500);
      if (ev.car === state.player) audio.skid();
    } else if (ev.type === 'boost') {
      spawnSparks(ev.car.x, ev.car.y, 14, state.rng);
      if (ev.car === state.player) audio.boost();
    } else if (ev.type === 'bump') {
      spawnSparks(ev.x, ev.y, 10, state.rng);
      if (ev.a === state.player || ev.b === state.player) audio.bump();
    } else if (ev.type === 'lap') {
      if (ev.car === state.player) {
        audio.chime();
        if (ev.lap <= TOTAL_LAPS) showBanner(`LAP ${ev.lap}`, 1.6);
        else showBanner('FINAL LAP DONE!', 1.6);
      }
    } else if (ev.type === 'finish') {
      if (ev.car === state.player) {
        showBanner('FINISH!', 2.2);
      }
    }
  }
}

/**
 * Advance the race by dt. `drivePlayer` steers the player's car; pass null to let
 * the autopilot drive (used by the ?shot= scenes). No-ops outside race/countdown.
 */
export function stepRace(game, dt, drivePlayer) {
  game.now += dt;
  if (game.screen === 'countdown') {
    const before = Math.ceil(game.countdown);
    game.countdown -= dt;
    const after = Math.ceil(game.countdown);
    if (after !== before && after > 0) audio.countBeep(false);
    if (game.countdown <= 0) {
      game.screen = 'race';
      game.goUntil = game.now + GO_HOLD;
      audio.countBeep(true);
      showBanner('GO!', GO_HOLD);
    }
    return;
  }
  if (game.screen !== 'race') return;
  game.raceTime += dt;
  const events = [];
  for (const car of game.cars) car.raceTime = game.raceTime;
  // Player: real input, or the autopilot in staged scenes.
  const player = game.player;
  if (!player.finished) {
    if (drivePlayer) {
      const drive = drivePlayer(game);
      stepCar(player, drive, dt, game.track, events);
    } else {
      driveAI(player, dt, game.track, events, game.rng, game.cars);
    }
  }
  for (const car of game.cars) {
    if (car === player || car.finished) continue;
    driveAI(car, dt, game.track, events, game.rng, game.cars);
  }
  resolveCollisions(game.cars, events);
  handleEvents(events);
  // Particles drift and fade.
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  // Engine note follows the player's speed.
  audio.setEngine(Math.min(1, Math.abs(player.speed) / 460), game.screen === 'race');
  // The player finished: a beat of chequered banner, then the results panel.
  if (player.finished && game.screen === 'race') {
    game.finishTimer += dt;
    if (game.finishTimer >= FINISH_HOLD) {
      game.screen = 'finished';
      game.banner = null; // the FINISH! banner must not show through the panel
      if (!game.fanfarePlayed) {
        audio.fanfare();
        game.fanfarePlayed = true;
      }
    }
  }
  // Announce position for screen readers, throttled by the second.
  const whole = Math.floor(game.raceTime);
  if (whole !== game.lastAnnounced) {
    game.lastAnnounced = whole;
    const pos = positionOf(player, game.cars);
    statusEl.textContent = `${GAME_TITLE}: lap ${Math.min(player.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}, position ${pos} of ${game.cars.length}, ${fmtTime(game.raceTime)}`;
  }
}

/** Read the player's keyboard/mouse into a drive command for this frame. */
function readPlayerDrive(game) {
  const player = game.player;
  // Mouse assist needs the car's screen position: project it through the camera.
  const scale = CAMERA.playScale;
  const sx = VIEW.width / 2 + (player.x - game.camera.x) * scale;
  return {
    steer: input.steer(game.now * 1000, sx),
    throttle: input.throttle,
    brake: input.brake,
  };
}

/** One animation frame: input, state, draw. */
let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000 || 1 / 60);
  last = nowMs;
  state.dt = dt;

  // In a staged ?shot= scene the frame is frozen: no input, no stepping, just draw.
  if (!shotName) {
    // Global keys, whatever the screen.
    if (input.wasPressed('mute')) {
      const muted = audio.toggleMute();
      showBanner(muted ? 'MUTED' : 'SOUND ON', 1.2);
    }
    if (state.screen === 'title') {
      if (input.wasPressed('start')) startRace();
    } else if (state.screen === 'paused') {
      if (input.wasPressed('pause')) state.screen = 'race';
      if (input.wasPressed('restart')) startRace();
      audio.idleEngine();
    } else if (state.screen === 'finished') {
      if (input.wasPressed('restart') || input.wasPressed('start')) startRace();
    } else {
      if (input.wasPressed('pause')) {
        state.screen = 'paused';
        audio.idleEngine();
      } else if (input.wasPressed('restart')) {
        startRace();
      } else {
        stepRace(state, dt, readPlayerDrive);
      }
    }
  }
  renderer.draw(state);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- boot ----
if (shotName) {
  // Staged scene: run the deterministic setup once, then hold the frame.
  stageShot(shotName, state, stepRace);
  state.dt = 1 / 60;
  renderer.draw(state);
  requestAnimationFrame(frame);
} else {
  document.title = GAME_TITLE;
  requestAnimationFrame(frame);
}
