// EMBERLINE CIRCUIT — configuration: world size, palette, track shape, cars, physics.
// Every number here is original to this game; nothing is copied from another racer.
export const GAME_TITLE = 'EMBERLINE CIRCUIT';
export const GAME_TAGLINE = 'Three laps. One ember ring. No brakes on the straight.';
export const TOTAL_LAPS = 3;

export const WORLD = { width: 2200, height: 1500 };
export const VIEW = { width: 1280, height: 720 };

export const TRACK_WIDTH = 116;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// The ember ring: one long straight along the bottom ("Ember Straight"), a tight
// hairpin on the right ("The Hook"), a fast top straight, and a wide banked sweep
// on the left. Control points for the closed Catmull-Rom centreline, clockwise.
export const TRACK_POINTS = [
  [340, 1150], [900, 1185], [1480, 1150], [1880, 1060],
  [2050, 880], [2020, 690], [1830, 560], [1380, 480],
  [880, 500], [480, 620], [230, 820], [210, 1020],
];

// Boost pads sit on Ember Straight, found at run time from these world spots.
export const PAD_SPOTS = [
  { x: 950, y: 1180 },
  { x: 1250, y: 1168 },
  { x: 1550, y: 1152 },
];
export const PAD_LENGTH = 96;
export const PAD_WIDTH = 74;

// Dusk ember palette: deep asphalt, glowing orange kerbs, warm floodlights.
export const PALETTE = {
  ground: '#1c1410',
  groundFar: '#241a13',
  grass: '#2e2a18',
  grassDark: '#262214',
  gravel: '#4a3b28',
  asphalt: '#26262e',
  asphaltEdge: '#1b1b22',
  kerbOrange: '#ff7a1a',
  kerbWhite: '#f5ead6',
  lineWhite: '#e8e2d2',
  tyre: '#14141a',
  tyreMark: '#3a3a44',
  stand: '#3d2b1e',
  standRoof: '#59371f',
  crowd: ['#ffd166', '#ff6b6b', '#7ec8ff', '#c58cff', '#f5ead6'],
  flood: '#ffd9a0',
  spark: '#ffb347',
  hud: '#fff3e0',
  hudDim: '#c9b18c',
  accent: '#ff8c1a',
};

// The four cars. You are #7 in ember yellow; the nearest rival always draws brightest.
export const CAR_DEFS = [
  { name: 'YOU', driver: 'Ember #7', color: '#ffcf3d', dark: '#a67c00', number: '7', skill: 0.97, player: true },
  { name: 'VEX', driver: 'Vex Marlowe', color: '#ff5a3c', dark: '#8f1d08', number: '21', skill: 0.99, player: false },
  { name: 'NOVA', driver: 'Nova Kade', color: '#37d6ff', dark: '#0b5a72', number: '44', skill: 0.95, player: false },
  { name: 'ASH', driver: 'Ash Rook', color: '#c58cff', dark: '#5b2d8f', number: '13', skill: 0.92, player: false },
];

export const PHYSICS = {
  accel: 430,          // px/s^2 on asphalt
  brake: 760,
  reverseMax: 130,
  drag: 0.32,          // per second, proportional
  rolling: 26,         // px/s^2 constant drag
  maxSpeed: 460,       // px/s on asphalt
  offMaxSpeed: 215,    // px/s on grass/gravel
  offAccel: 0.45,      // accel multiplier off-track
  turnRate: 2.75,      // rad/s at full steer
  grip: 5.2,           // how fast heading follows velocity direction
  boostAdd: 200,       // px/s added by a pad
  boostMax: 640,
  boostTime: 1.15,     // seconds of boost
  bumpLoss: 0.16,      // speed lost in a car-to-car bump
  carRadius: 17,
};

// Speed readout: pixels per second mapped to km/h for the HUD.
export const KMH_PER_PXS = 0.62;

// Camera and HUD tuning, kept here so render.js stays about drawing, not numbers.
export const CAMERA = {
  playScale: 0.82,     // follow-cam zoom while racing
  titleScale: 0.52,    // whole-track fit on the title screen
  lookAhead: 46,       // px ahead of the player car the camera leads by
  smooth: 5.5,         // camera catch-up rate per second
};

export const HUD = {
  minimap: { x: 1052, y: 528, w: 200, h: 140 },
  lapFont: '700 44px system-ui, sans-serif',
  bigFont: '800 30px system-ui, sans-serif',
  midFont: '700 20px system-ui, sans-serif',
  smallFont: '600 15px system-ui, sans-serif',
  panel: 'rgba(12, 8, 6, 0.62)',
};

// Countdown timing and the messages the race shows.
export const COUNTDOWN_STEP = 0.75; // seconds per 3 / 2 / 1 beat
export const GO_HOLD = 0.9;         // seconds the GO banner stays up
export const FINISH_HOLD = 1.4;     // seconds of chequered banner before the panel
