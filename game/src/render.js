// All drawing: the dusk circuit, the cars, the particles, the HUD and the screens.
// The camera follows the player while racing and shows the whole ring on the title
// screen; the HUD is drawn on the canvas so it appears in every screenshot.
import { CAMERA, GAME_TAGLINE, GAME_TITLE, HUD, KMH_PER_PXS, PALETTE, TOTAL_LAPS, VIEW, WORLD } from './config.js';
import { makeRng } from './random.js';
import { positionOf } from './cars.js';

export function fmtTime(t) {
  if (!t || t <= 0 || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const rng = makeRng(20261202);

  // ---- scenery, scattered once from the seed so every load looks the same ----
  const grassDots = [];
  for (let i = 0; i < 900; i += 1) {
    grassDots.push({ x: rng.range(0, WORLD.width), y: rng.range(0, WORLD.height), r: rng.range(1, 3.2), light: rng.chance(0.5) });
  }
  const gravelPatches = [];
  for (let i = 0; i < 260; i += 1) {
    gravelPatches.push({ x: rng.range(1960, 2180), y: rng.range(640, 1020), r: rng.range(2, 6) });
  }
  const stands = [
    { x: 560, y: 1300, w: 420, h: 64, label: 'EMBER STAND' },
    { x: 1080, y: 1300, w: 420, h: 64, label: 'STRAIGHT STAND' },
    { x: 760, y: 330, w: 460, h: 56, label: 'SWEEP STAND' },
  ];
  const crowdDots = [];
  for (const s of stands) {
    for (let i = 0; i < 90; i += 1) {
      crowdDots.push({ x: s.x + rng.range(8, s.w - 8), y: s.y + rng.range(10, s.h - 12), c: rng.pick(PALETTE.crowd) });
    }
  }
  const floodPoles = [
    { x: 420, y: 1000 }, { x: 1150, y: 1330 }, { x: 1900, y: 1240 },
    { x: 2050, y: 620 }, { x: 1200, y: 360 }, { x: 320, y: 480 },
  ];

  /** Tyre stacks outside the tight bends, computed from the track itself. */
  function tyreStacks(track) {
    const stacks = [];
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    for (let i = 0; i < track.n; i += 14) {
      const bend = Math.abs(track.pointAt(track.cum[i] + 20).angle - track.pointAt(track.cum[i] - 20).angle);
      if (bend < 0.10) continue;
      const px = track.xs[i];
      const py = track.ys[i];
      let ox = px - cx;
      let oy = py - cy;
      const ol = Math.hypot(ox, oy) || 1;
      ox /= ol; oy /= ol;
      stacks.push({ x: px + ox * (track.half + 20), y: py + oy * (track.half + 20) });
    }
    return stacks;
  }
  let stacks = null;

  // ---- world drawing ----
  function drawGround() {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    g.addColorStop(0, '#241a13');
    g.addColorStop(0.55, PALETTE.ground);
    g.addColorStop(1, '#191009');
    ctx.fillStyle = g;
    ctx.fillRect(-80, -80, WORLD.width + 160, WORLD.height + 160);
    for (const d of grassDots) {
      ctx.fillStyle = d.light ? 'rgba(120, 110, 60, 0.25)' : 'rgba(10, 8, 4, 0.35)';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(74, 59, 40, 0.5)';
    for (const p of gravelPatches) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function edgePath(track, side) {
    ctx.beginPath();
    for (let i = 0; i <= track.n; i += 1) {
      const k = i % track.n;
      const x = track.xs[k] + track.nx[k] * track.half * side;
      const y = track.ys[k] + track.ny[k] * track.half * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawTrack(track) {
    // Asphalt: dark edge, then the racing surface.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= track.n; i += 1) {
      const k = i % track.n;
      if (i === 0) ctx.moveTo(track.xs[k], track.ys[k]);
      else ctx.lineTo(track.xs[k], track.ys[k]);
    }
    ctx.closePath();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = track.width + 14;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = track.width;
    ctx.stroke();
    // Centre dashes, faint, so the ring reads at a glance.
    ctx.setLineDash([34, 46]);
    ctx.strokeStyle = 'rgba(232, 226, 210, 0.16)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs on both edges: orange base, white dashes over it.
    for (const side of [1, -1]) {
      edgePath(track, side);
      ctx.strokeStyle = PALETTE.kerbOrange;
      ctx.lineWidth = 12;
      ctx.stroke();
      edgePath(track, side);
      ctx.setLineDash([30, 30]);
      ctx.strokeStyle = PALETTE.kerbWhite;
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawStartLine(track) {
    const p = track.pointAt(0);
    const ux = Math.cos(p.angle);
    const uy = Math.sin(p.angle);
    const cols = 8;
    const rows = 2;
    const cell = track.width / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - rows / 2) * 12;
        const across = (c - cols / 2) * cell + cell / 2;
        const x = p.x + ux * along - uy * across;
        const y = p.y + uy * along + ux * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f0e0' : '#14141a';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.angle);
        ctx.fillRect(-6, -cell / 2, 12, cell);
        ctx.restore();
      }
    }
  }

  function drawPads(track, now) {
    for (const pad of track.pads) {
      const pulse = 0.55 + 0.45 * Math.sin(now * 5 + pad.s);
      const glow = pad.lit > 0 ? 1 : pulse;
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.globalAlpha = 0.25 + 0.55 * glow;
      ctx.fillStyle = '#ff7a1a';
      roundRect(ctx, -pad.length / 2, -pad.width / 2, pad.length, pad.width, 10);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffd166';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 28 - 14, -22);
        ctx.lineTo(i * 28 + 14, 0);
        ctx.lineTo(i * 28 - 14, 22);
        ctx.lineTo(i * 28 - 2, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      if (pad.lit > 0) pad.lit = Math.max(0, pad.lit - 0.03);
    }
  }

  function drawScenery(track) {
    if (!stacks) stacks = tyreStacks(track);
    // Grandstands with a crowd of dots.
    for (const s of stands) {
      ctx.fillStyle = PALETTE.standRoof;
      roundRect(ctx, s.x - 6, s.y - 14, s.w + 12, 18, 6);
      ctx.fill();
      ctx.fillStyle = PALETTE.stand;
      roundRect(ctx, s.x, s.y, s.w, s.h, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.label, s.x + s.w / 2, s.y + s.h - 8);
    }
    for (const d of crowdDots) {
      ctx.fillStyle = d.c;
      ctx.fillRect(d.x, d.y, 3, 3);
    }
    // Tyre stacks.
    for (const st of stacks) {
      ctx.fillStyle = PALETTE.tyre;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.tyreMark;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Floodlight poles + warm pools of light.
    for (const p of floodPoles) {
      const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 300);
      g.addColorStop(0, 'rgba(255, 217, 160, 0.14)');
      g.addColorStop(1, 'rgba(255, 217, 160, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 300, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3a44';
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      ctx.fillStyle = PALETTE.flood;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- cars, particles, skid marks ----
  function drawCar(car, isNearestRival, now) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 22, 13, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Nearest rival glows: it is the one you are racing.
    if (isNearestRival) {
      ctx.shadowColor = car.color;
      ctx.shadowBlur = 22;
    }
    if (car.boost > 0) {
      ctx.fillStyle = 'rgba(255, 140, 26, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-20, -8);
      ctx.lineTo(-20 - 18 - Math.random() * 10, 0);
      ctx.lineTo(-20, 8);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = car.color;
    roundRect(ctx, -21, -11, 42, 22, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = car.dark;
    roundRect(ctx, -21, -11, 42, 22, 7);
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    // Nose stripe, cockpit, spoiler, number.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(8, -2, 12, 4);
    ctx.fillStyle = '#101018';
    roundRect(ctx, -4, -8, 13, 16, 4);
    ctx.fill();
    ctx.fillStyle = car.dark;
    ctx.fillRect(-21, -12, 5, 24);
    ctx.fillStyle = '#f5f0e0';
    ctx.beginPath();
    ctx.arc(-1, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14141a';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.number, -1, 0.5);
    // Headlight glow at the front, dusk racing.
    ctx.fillStyle = 'rgba(255, 240, 190, 0.9)';
    ctx.beginPath();
    ctx.arc(21, -6, 2.5, 0, Math.PI * 2);
    ctx.arc(21, 6, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  function drawParticles(particles) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSkids(marks) {
    ctx.save();
    ctx.strokeStyle = 'rgba(10, 10, 14, 0.35)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of marks) {
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- HUD (screen space) ----
  function panel(x, y, w, h) {
    ctx.fillStyle = HUD.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 140, 26, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHUD(state) {
    const player = state.player;
    const pos = positionOf(player, state.cars);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // LAP, big, top left.
    panel(18, 16, 210, 86);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText('LAP', 34, 40);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = HUD.lapFont;
    ctx.fillText(`${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 32, 86);
    // Position, top centre-left.
    panel(244, 16, 150, 86);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText('POSITION', 260, 40);
    ctx.fillStyle = pos === 1 ? '#ffd166' : PALETTE.hud;
    ctx.font = HUD.lapFont;
    ctx.fillText(`${pos} / ${state.cars.length}`, 258, 86);
    // Speed, top right.
    panel(1052, 16, 210, 86);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText('SPEED', 1068, 40);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = HUD.lapFont;
    ctx.fillText(`${Math.round(Math.abs(player.speed) * KMH_PER_PXS)}`, 1066, 86);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText('km/h', 1170, 86);
    // Race time + best lap, bottom left.
    panel(18, 618, 300, 86);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText('RACE TIME', 34, 642);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = HUD.bigFont;
    ctx.fillText(fmtTime(state.raceTime), 32, 676);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText(`BEST LAP  ${fmtTime(player.bestLap)}`, 34, 696);
    // Minimap, bottom right.
    drawMinimap(state);
    // Off-track warning.
    if (player.offTrack && state.screen === 'race') {
      ctx.fillStyle = '#ffb347';
      ctx.font = HUD.midFont;
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING', VIEW.width / 2, 130);
      ctx.textAlign = 'left';
    }
    // Boost flash.
    if (player.boost > 0 && state.screen === 'race') {
      ctx.fillStyle = '#ff8c1a';
      ctx.font = HUD.midFont;
      ctx.textAlign = 'center';
      ctx.fillText('BOOST!', VIEW.width / 2, 160);
      ctx.textAlign = 'left';
    }
  }

  function drawMinimap(state) {
    const box = HUD.minimap;
    panel(box.x, box.y, box.w, box.h);
    const track = state.track;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < track.n; i += 8) {
      minX = Math.min(minX, track.xs[i]); maxX = Math.max(maxX, track.xs[i]);
      minY = Math.min(minY, track.ys[i]); maxY = Math.max(maxY, track.ys[i]);
    }
    const sx = (box.w - 24) / (maxX - minX);
    const sy = (box.h - 24) / (maxY - minY);
    const sc = Math.min(sx, sy);
    const ox = box.x + 12 + ((box.w - 24) - (maxX - minX) * sc) / 2;
    const oy = box.y + 12 + ((box.h - 24) - (maxY - minY) * sc) / 2;
    const map = (x, y) => [ox + (x - minX) * sc, oy + (y - minY) * sc];
    ctx.strokeStyle = 'rgba(245, 234, 214, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= track.n; i += 4) {
      const [mx, my] = map(track.xs[i % track.n], track.ys[i % track.n]);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      const [mx, my] = map(car.x, car.y);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(mx, my, car.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('EMBERLINE', box.x + 10, box.y + box.h - 6);
  }

  // ---- screens ----
  function drawTitle(state) {
    ctx.fillStyle = 'rgba(10, 6, 4, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('A TOP-DOWN CIRCUIT RACER  •  3 LAPS  •  4 CARS', VIEW.width / 2, 168);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.shadowColor = '#ff7a1a';
    ctx.shadowBlur = 34;
    ctx.fillText(GAME_TITLE, VIEW.width / 2, 262);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd9a0';
    ctx.font = 'italic 600 26px system-ui, sans-serif';
    ctx.fillText(GAME_TAGLINE, VIEW.width / 2, 306);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = HUD.midFont;
    ctx.fillText('YOU are Ember #7 — beat VEX, NOVA and ASH around the ring.', VIEW.width / 2, 352);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText('↑ / W accelerate    ↓ / S brake    ← → / A D steer    mouse steers too', VIEW.width / 2, 396);
    ctx.fillText('P pause    M mute    R restart    ENTER to race', VIEW.width / 2, 420);
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 24px system-ui, sans-serif';
    const blink = 0.6 + 0.4 * Math.sin(state.now * 4);
    ctx.globalAlpha = blink;
    ctx.fillText('PRESS ENTER TO RACE', VIEW.width / 2, 480);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawCountdown(state) {
    const n = Math.ceil(state.countdown);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hud;
    ctx.font = '800 120px system-ui, sans-serif';
    ctx.shadowColor = '#ff7a1a';
    ctx.shadowBlur = 40;
    ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 + 40);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 6, 4, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hud;
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 340);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.midFont;
    ctx.fillText('P to resume   •   R to restart', VIEW.width / 2, 392);
    ctx.textAlign = 'left';
  }

  function drawFinished(state) {
    ctx.fillStyle = 'rgba(10, 6, 4, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const player = state.player;
    const pos = positionOf(player, state.cars);
    const cx = VIEW.width / 2;
    panel(cx - 260, 150, 520, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd166' : PALETTE.hud;
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : 'RACE OVER', cx, 224);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = HUD.smallFont;
    ctx.fillText(`FINISHED ${pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : '4th'} OF ${state.cars.length}`, cx, 256);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = HUD.bigFont;
    ctx.fillText(`FINAL TIME   ${fmtTime(player.finishTime)}`, cx, 316);
    ctx.fillText(`BEST LAP     ${fmtTime(player.bestLap)}`, cx, 360);
    ctx.font = HUD.midFont;
    ctx.fillStyle = PALETTE.hudDim;
    const order = [...state.cars].sort((a, b) => (a.finishTime || 1e9) - (b.finishTime || 1e9));
    order.forEach((car, i) => {
      ctx.fillStyle = car.color;
      // Rivals still on track when you finish are mid-lap, not DNF.
      const result = car.finished ? fmtTime(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}/3`;
      ctx.fillText(`${i + 1}. ${car.name} — ${result}`, cx, 404 + i * 26);
    });
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 22px system-ui, sans-serif';
    const blink = 0.6 + 0.4 * Math.sin(state.now * 4);
    ctx.globalAlpha = blink;
    ctx.fillText('PRESS R TO RACE AGAIN', cx, 510);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawBanner(state) {
    if (!state.banner || state.now > state.banner.until) return;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.shadowColor = '#ff7a1a';
    ctx.shadowBlur = 18;
    ctx.fillText(state.banner.text, VIEW.width / 2, 200);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }

  // ---- main draw ----
  function draw(state) {
    const player = state.player;
    // Camera: whole ring on the title screen, follow-cam once racing.
    let scale;
    let cx;
    let cy;
    if (state.screen === 'title') {
      scale = CAMERA.titleScale;
      cx = WORLD.width / 2;
      cy = WORLD.height / 2;
    } else {
      scale = CAMERA.playScale;
      cx = player.x + Math.cos(player.angle) * CAMERA.lookAhead;
      cy = player.y + Math.sin(player.angle) * CAMERA.lookAhead;
    }
    state.camera.x += (cx - state.camera.x) * Math.min(1, CAMERA.smooth * state.dt);
    state.camera.y += (cy - state.camera.y) * Math.min(1, CAMERA.smooth * state.dt);
    if (state.screen === 'title') { state.camera.x = cx; state.camera.y = cy; }
    const camX = state.camera.x;
    const camY = state.camera.y;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e0a07';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.setTransform(scale, 0, 0, scale, VIEW.width / 2 - camX * scale, VIEW.height / 2 - camY * scale);
    drawGround();
    drawTrack(state.track);
    drawStartLine(state.track);
    drawPads(state.track, state.now);
    drawScenery(state.track);
    drawSkids(state.skidMarks);
    // Nearest rival draws brightest, with a glow.
    let nearestRival = null;
    let nearestD = Infinity;
    for (const car of state.cars) {
      if (car.player) continue;
      const d = Math.hypot(car.x - player.x, car.y - player.y);
      if (d < nearestD) { nearestD = d; nearestRival = car; }
    }
    for (const car of state.cars) {
      if (car !== state.player) drawCar(car, car === nearestRival, state.now);
    }
    drawCar(player, false, state.now);
    drawParticles(state.particles);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawHUD(state);
    drawBanner(state);
    if (state.screen === 'title') drawTitle(state);
    else if (state.screen === 'countdown') drawCountdown(state);
    else if (state.screen === 'paused') drawPaused();
    else if (state.screen === 'finished') drawFinished(state);
  }

  return { draw };
}
