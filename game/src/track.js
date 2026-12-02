// The circuit: a closed Catmull-Rom centreline through TRACK_POINTS, resampled to
// even 4 px steps so distance-along-track, nearest-point and curvature are cheap.
// All race logic (laps, positions, AI steering, off-track) reads from this module.
import { HALF_WIDTH, PAD_LENGTH, PAD_SPOTS, PAD_WIDTH, TRACK_POINTS, TRACK_WIDTH } from './config.js';

const SAMPLE_STEP = 4;      // px between resampled centreline points
const CATMULL_SUBDIV = 24;  // raw samples per control segment before resampling

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Raw closed Catmull-Rom samples, one loop, no resampling yet. */
function rawLoop() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < CATMULL_SUBDIV; k += 1) out.push(catmull(p0, p1, p2, p3, k / CATMULL_SUBDIV));
  }
  return out;
}

/** Walk the raw loop and drop a point every SAMPLE_STEP px of arc length. */
function resample(raw) {
  const pts = [];
  let next = 0; // distance along the loop of the next point to drop
  let walked = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (seg === 0) continue;
    while (next <= walked + seg) {
      const t = (next - walked) / seg;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      next += SAMPLE_STEP;
    }
    walked += seg;
  }
  return pts;
}

export function buildTrack() {
  const raw = rawLoop();
  const pts = resample(raw);
  const n = pts.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const tx = new Float64Array(n); // unit tangent
  const ty = new Float64Array(n);
  const nx = new Float64Array(n); // unit normal (left of travel)
  const ny = new Float64Array(n);
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    xs[i] = pts[i][0];
    ys[i] = pts[i][1];
  }
  for (let i = 0; i < n; i += 1) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    let dx = xs[b] - xs[a];
    let dy = ys[b] - ys[a];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    tx[i] = dx; ty[i] = dy;
    nx[i] = -dy; ny[i] = dx;
    cum[i + 1] = cum[i] + Math.hypot(xs[(i + 1) % n] - xs[i], ys[(i + 1) % n] - ys[i]);
  }
  const length = cum[n];

  // Boost pads: snap each PAD_SPOT to its nearest centreline distance.
  const pads = PAD_SPOTS.map((spot) => {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i += 1) {
      const d = (xs[i] - spot.x) ** 2 + (ys[i] - spot.y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { s: cum[best], x: xs[best], y: ys[best], angle: Math.atan2(ty[best], tx[best]), length: PAD_LENGTH, width: PAD_WIDTH, lit: 0 };
  });

  const track = {
    n, xs, ys, tx, ty, nx, ny, cum, length, width: TRACK_WIDTH, half: HALF_WIDTH, pads,
    /** Centreline point at distance s (wraps around the loop). */
    pointAt(s) {
      const d = ((s % length) + length) % length;
      const i = Math.min(n - 1, Math.floor(d / SAMPLE_STEP));
      return { x: xs[i], y: ys[i], angle: Math.atan2(ty[i], tx[i]), index: i };
    },
    /** How sharply the track bends at distance s: |turn| per metre of track. */
    curvatureAt(s) {
      const a = this.pointAt(s).angle;
      const b = this.pointAt(s + 40).angle;
      let diff = b - a;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      return Math.abs(diff) / 40;
    },
    /**
     * Nearest centreline sample to (x, y). `hint` is the caller's last index: cars
     * move a few px per step, so a small window around it is almost always right
     * and a full scan is only the fallback. Returns { s, dist, index, x, y }.
     */
    nearest(x, y, hint = -1) {
      const search = (from, to) => {
        let best = -1;
        let bestD = Infinity;
        for (let k = from; k <= to; k += 1) {
          const i = ((k % n) + n) % n;
          const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
          if (d < bestD) { bestD = d; best = i; }
        }
        return { index: best, dist: Math.sqrt(bestD) };
      };
      let found;
      if (hint >= 0) {
        found = search(hint - 48, hint + 48);
        // If the window's edge won, the car jumped further than the window: rescan all.
        if (found.index === ((hint - 48) % n + n) % n || found.index === (hint + 48) % n) found = search(0, n - 1);
      } else {
        found = search(0, n - 1);
      }
      const i = found.index;
      return { s: cum[i], dist: found.dist, index: i, x: xs[i], y: ys[i] };
    },
  };
  return track;
}
