// Cars: the starting grid, the AI rivals, collisions, and race positions.
// AI drivers follow the centreline with a look-ahead point and a target speed that
// drops with the curvature ahead — fast on Ember Straight, careful through The Hook.
import { CAR_DEFS, PHYSICS, TOTAL_LAPS } from './config.js';
import { stepCar } from './physics.js';

/** Place the four cars on the grid, two by two, just behind the start line. */
export function createCars(track) {
  const start = track.pointAt(0);
  const cars = CAR_DEFS.map((def, i) => {
    const row = Math.floor(i / 2);      // 0 = front row, 1 = back row
    const col = i % 2;                  // 0 = left, 1 = right
    const back = 34 + row * 52;
    const side = (col === 0 ? -1 : 1) * 26;
    const x = start.x - Math.cos(start.angle) * back - Math.sin(start.angle) * side;
    const y = start.y - Math.sin(start.angle) * back + Math.cos(start.angle) * side;
    const near = track.nearest(x, y, -1);
    return {
      ...def,
      x, y, angle: start.angle, speed: 0,
      lap: 1, s: near.s, prevS: near.s, nearIndex: near.index, progress: near.s,
      started: false, offTrack: false, boost: 0, finished: false, finishTime: 0,
      lapTimes: [], lapStart: 0, bestLap: 0, raceTime: 0,
      offset: (i - 1.5) * 14, // each AI takes a slightly different line
      wobble: 0,
    };
  });
  return cars;
}

/** One AI step: steer toward a look-ahead point, brake for bends, then drive.
 * `others` (optional) is the full car list: the driver steers around a rival
 * directly ahead instead of shunting it lap after lap. */
export function driveAI(car, dt, track, events, rng, others = null) {
  if (car.finished) return;
  const look = 130 + Math.abs(car.speed) * 0.55;
  // Off the asphalt, forget the racing line: aim at the centreline just ahead
  // so the car rejoins instead of chording across the infield.
  const target = car.offTrack
    ? track.pointAt(car.s + 30)
    : track.pointAt(car.s + look + car.offset * 0.4);
  const ahead = track.pointAt(car.s + look);
  // Target speed from the bendiness ahead: hairpin slow, straight flat-out.
  // curvature is 1 / bend radius, so a lateral-grip limit v = sqrt(a * R)
  // gives the hairpin ~200 px/s and the sweep ~310, capped at top speed and
  // at what the steering can actually turn (v = turnRate * R).
  const bend = Math.max(
    track.curvatureAt(car.s + 60),
    track.curvatureAt(car.s + 160),
    track.curvatureAt(car.s + 300),
  );
  const radius = bend > 0.0001 ? 1 / bend : 1e6;
  const cornerSpeed = Math.max(165, Math.min(
    PHYSICS.maxSpeed,
    Math.sqrt(400 * radius),
    PHYSICS.turnRate * radius * 0.9,
  ));
  const targetSpeed = Math.min(PHYSICS.maxSpeed * car.skill, cornerSpeed);
  const tx = target.x - car.x;
  const ty = target.y - car.y;
  const want = Math.atan2(ty, tx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  car.wobble += dt;
  let steer = Math.max(-1, Math.min(1, diff * 2.4 + Math.sin(car.wobble * 1.7 + car.offset) * 0.05));
  // Avoidance: a rival right ahead gets steered around, not shunted.
  let lift = false;
  if (others) {
    for (const o of others) {
      if (o === car || o.finished) continue;
      const dx = o.x - car.x;
      const dy = o.y - car.y;
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      const side = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
      if (ahead > 0 && ahead < 120 && Math.abs(side) < 42) {
        steer = Math.max(-1, Math.min(1, steer - Math.sign(side || 1) * 0.55));
        if (ahead < 55) lift = true;
      }
    }
  }
  const throttle = car.speed < targetSpeed && !lift;
  const brake = car.speed > targetSpeed + 40;
  stepCar(car, { steer, throttle, brake }, dt, track, events);
}

/** Push overlapping cars apart and charge both a speed penalty for the bump. */
export function resolveCollisions(cars, events) {
  const r = PHYSICS.carRadius;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = r * 2 - 4;
      if (d === 0 || d >= min) continue;
      const push = (min - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      // The speed penalty is charged only on the closing speed, so two cars
      // riding side by side are not ground to a halt frame after frame: a
      // rear-end shunt costs speed, a gentle rub costs almost nothing.
      const avx = a.speed * Math.cos(a.angle);
      const avy = a.speed * Math.sin(a.angle);
      const bvx = b.speed * Math.cos(b.angle);
      const bvy = b.speed * Math.sin(b.angle);
      const closing = (avx - bvx) * ux + (avy - bvy) * uy;
      if (closing > 20) {
        const loss = Math.min(0.3, PHYSICS.bumpLoss + closing / 1200);
        a.speed *= 1 - loss;
        b.speed *= 1 - loss;
        events.push({ type: 'bump', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a, b });
      }
    }
  }
}

/**
 * Race order, best first. Finishers rank by finish time; everyone else by
 * progress (laps + distance). Returns a new array, most ahead first.
 */
export function rankCars(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

/** 1-based position of `car` among all cars. */
export function positionOf(car, cars) {
  return rankCars(cars).indexOf(car) + 1;
}

/** True when every car has finished (or the player has, and the rest are done). */
export function allFinished(cars) {
  return cars.every((c) => c.finished);
}

/** The race is decided once the player finishes and at most one rival is left. */
export function raceDecided(cars) {
  const player = cars.find((c) => c.player);
  return player && player.finished;
}

/** How many cars are still racing. */
export function racingCount(cars) {
  return cars.filter((c) => !c.finished).length;
}
