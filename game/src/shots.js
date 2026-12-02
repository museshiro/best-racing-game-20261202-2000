// Deterministic screenshot scenes behind ?shot=start|play|overtake|end.
// Each one plays the real rules forward from a fresh grid with the autopilot
// driving every car, so the frame is what a real race looks like and the same
// seed always gives the same frame. No input is read while a scene is staged.
import { CAMERA, TOTAL_LAPS, WORLD } from './config.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 24;
const OVERTAKE_SEARCH_SECONDS = 75;
const END_LIMIT_SECONDS = 420;

/** Put the camera where the draw pass expects it, so the first frame is right. */
function snapCamera(game) {
  if (game.screen === 'title') {
    game.camera.x = WORLD.width / 2;
    game.camera.y = WORLD.height / 2;
  } else {
    const p = game.player;
    game.camera.x = p.x + Math.cos(p.angle) * CAMERA.lookAhead;
    game.camera.y = p.y + Math.sin(p.angle) * CAMERA.lookAhead;
  }
}

/** Run the race forward for `seconds` with the autopilot driving the player. */
function simulate(game, stepRace, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.screen === 'finished') break;
    stepRace(game, STEP, null);
  }
}

/** The player is tucked right behind a rival: close, same direction, on track. */
function isOvertakeMoment(game) {
  const p = game.player;
  if (p.finished || p.offTrack) return false;
  for (const car of game.cars) {
    if (car === p || car.finished) continue;
    const dx = car.x - p.x;
    const dy = car.y - p.y;
    const ahead = dx * Math.cos(p.angle) + dy * Math.sin(p.angle);
    const side = Math.abs(-dx * Math.sin(p.angle) + dy * Math.cos(p.angle));
    if (ahead > 35 && ahead < 150 && side < 46) return true;
  }
  return false;
}

/**
 * Stage the named scene on `game` (already a fresh createGame) and leave it on
 * the screen to draw. Unknown names behave like 'start'.
 */
export function stageShot(name, game, stepRace) {
  if (name === 'play' || name === 'overtake' || name === 'end') {
    game.screen = 'race';
    game.countdown = 0;
    if (name === 'play') {
      simulate(game, stepRace, PLAY_SECONDS);
      game.screen = 'race';
    } else if (name === 'overtake') {
      // Hunt for a genuine close-racing moment; fall back to a staged one.
      let found = false;
      const total = Math.floor(OVERTAKE_SEARCH_SECONDS / STEP);
      for (let i = 0; i < total; i += 1) {
        if (game.screen === 'finished') break;
        stepRace(game, STEP, null);
        if (i % 30 === 0 && isOvertakeMoment(game)) { found = true; break; }
      }
      if (!found) {
        // Stage it by hand on Ember Straight: the pack bunched on lap 2, the
        // player drafting VEX with NOVA and ASH just behind. Every car gets a
        // coherent lap, progress and clock so the HUD reads true.
        const spots = [
          { name: 'VEX', s: 1150, speed: 380 },
          { name: 'YOU', s: 1055, speed: 420 },
          { name: 'NOVA', s: 950, speed: 390 },
          { name: 'ASH', s: 860, speed: 385 },
        ];
        game.raceTime = 17.0;
        for (const spot of spots) {
          const car = game.cars.find((c) => c.name === spot.name);
          const p = game.track.pointAt(spot.s);
          const side = (car.offset || 0) * 0.5;
          car.x = p.x - Math.sin(p.angle) * side;
          car.y = p.y + Math.cos(p.angle) * side;
          car.angle = p.angle;
          car.speed = spot.speed;
          car.s = spot.s;
          car.prevS = spot.s;
          car.nearIndex = p.index;
          car.lap = 2;
          car.started = true;
          car.finished = false;
          car.finishTime = 0;
          car.lapStart = 11.5;
          car.raceTime = game.raceTime;
          car.progress = (car.lap - 1) * game.track.length + car.s;
          if (car.lapTimes.length === 0) car.lapTimes = [11.5];
          if (!car.bestLap) car.bestLap = 11.5;
        }
        game.screen = 'race';
      }
    } else {
      simulate(game, stepRace, END_LIMIT_SECONDS);
      // If the autopilot somehow never finished, force the panel: a 3-lap race
      // at autopilot pace always ends well inside the limit.
      if (game.screen !== 'finished') {
        const p = game.player;
        if (!p.finished) {
          p.finished = true;
          p.finishTime = game.raceTime;
          p.lap = TOTAL_LAPS + 1;
        }
        game.screen = 'finished';
        game.finishTimer = 99;
      }
    }
  } else {
    // 'start' (and anything else): title screen over the whole ring, cars on grid.
    game.screen = 'title';
  }
  game.now = 12; // late enough that the title blink and pad pulse read well
  snapCamera(game);
  return game;
}
