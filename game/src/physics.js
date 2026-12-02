// Car physics: one step of arcade driving for a single car.
// Steering turns the heading; speed follows throttle/brake/drag; the track decides
// whether the car is on asphalt (fast) or grass (slow, sparking). Lap crossings are
// detected here from the distance-along-track wrapping past the start line.
import { PHYSICS, TOTAL_LAPS } from './config.js';

/**
 * Step `car` forward by dt seconds. `drive` is { steer, throttle, brake }.
 * Events (sparks, boost, skid, lap) are pushed into `events` for the caller.
 */
export function stepCar(car, drive, dt, track, events) {
  const off = car.offTrack;
  const maxSpeed = car.boost > 0 ? PHYSICS.boostMax : (off ? PHYSICS.offMaxSpeed : PHYSICS.maxSpeed);
  const accel = PHYSICS.accel * (off ? PHYSICS.offAccel : 1);

  // Steering: full lock only at low speed, easing off as the car gets fast.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 140);
  const steerAuthority = 0.35 + 0.65 * speedFactor;
  const highSpeedCalm = 1 - 0.45 * Math.min(1, Math.abs(car.speed) / PHYSICS.maxSpeed);
  car.angle += drive.steer * PHYSICS.turnRate * steerAuthority * highSpeedCalm * dt * Math.sign(car.speed || 1);

  if (drive.throttle) car.speed += accel * dt;
  if (drive.brake) {
    car.speed -= (car.speed > 20 ? PHYSICS.brake : PHYSICS.accel * 0.5) * dt;
    if (car.speed < -PHYSICS.reverseMax) car.speed = -PHYSICS.reverseMax;
  }
  // Drag: proportional plus a small constant rolling drag.
  car.speed -= car.speed * PHYSICS.drag * dt;
  car.speed -= Math.sign(car.speed) * PHYSICS.rolling * dt;
  if (Math.abs(car.speed) < 4 && !drive.throttle && !drive.brake) car.speed = 0;
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 900 * dt);
  if (car.speed < -PHYSICS.reverseMax) car.speed = -PHYSICS.reverseMax;

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Where on the track are we now? Nearest centreline sample + distance from it.
  const near = track.nearest(car.x, car.y, car.nearIndex);
  car.nearIndex = near.index;
  const wasOff = car.offTrack;
  car.offTrack = near.dist > track.half - 6;

  // Lap crossing: s wraps from near the end of the loop to near the start.
  // The FIRST crossing is the race start (the grid sits behind the line): it
  // starts lap 1's clock and records no lap time. Later crossings close a lap.
  if (car.prevS > track.length * 0.75 && near.s < track.length * 0.25 && car.speed > 0) {
    if (!car.started) {
      car.started = true;
      car.lap = 1;
      car.lapStart = car.raceTime;
    } else {
      car.lap += 1;
      const lapTime = car.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (lapTime > 0 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
      car.lapStart = car.raceTime;
      events.push({ type: 'lap', car, lap: car.lap, time: lapTime });
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = car.raceTime;
        events.push({ type: 'finish', car });
      }
    }
  }
  car.prevS = near.s;
  car.s = near.s;
  // Ranking key: laps completed plus distance along the current lap. Crossing the
  // line bumps lap to 4, so a finished car sits just past 3 full laps — ahead of
  // anyone still on lap 3. cars.js breaks ties between finishers by finish time.
  car.progress = (car.lap - 1) * track.length + near.s;

  // Boost pads: on the straight, a glowing pad adds speed and a whoosh.
  if (car.boost <= 0) {
    for (const pad of track.pads) {
      let ds = Math.abs(near.s - pad.s);
      ds = Math.min(ds, track.length - ds);
      if (ds < pad.length / 2 && near.dist < pad.width / 2 && car.speed > 60) {
        car.boost = PHYSICS.boostTime;
        car.speed = Math.min(car.speed + PHYSICS.boostAdd, PHYSICS.boostMax);
        pad.lit = 1;
        events.push({ type: 'boost', car });
        break;
      }
    }
  }
  if (car.boost > 0) car.boost -= dt;

  // Sparks: off-track at speed, or a hard skid while braking into a corner.
  if (car.offTrack && Math.abs(car.speed) > 90) {
    events.push({ type: 'spark', x: car.x, y: car.y, n: 2 });
  }
  if (drive.brake && Math.abs(car.speed) > 240 && Math.abs(drive.steer) > 0.4) {
    events.push({ type: 'skid', x: car.x, y: car.y, angle: car.angle });
  }
  if (car.offTrack && !wasOff && Math.abs(car.speed) > 120) events.push({ type: 'rumble', car });
  return near;
}
