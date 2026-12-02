# EMBERLINE CIRCUIT

[![Make the best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/museshiro/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/museshiro/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

[Make the best racing game — bounty page](https://make.fun/bounty/best-racing-game-20261202-2000)

**Three laps. One ember ring. No brakes on the straight.**

A complete original top-down 2D circuit racer, built for the make.fun bounty
"Make the best racing game". You are Ember #7, racing VEX, NOVA and ASH for three
laps around a glowing ember ring: one long straight (Ember Straight, with orange
boost pads), one tight hairpin (The Hook), and a wide banked sweep, ringed by
kerbs, tyre walls, grandstands and warm floodlights at dusk.

## How to play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

- **↑ / W** accelerate, **↓ / S** brake and reverse, **← → / A D** steer.
  The mouse steers too: hold the pointer left or right of your car, and hold the
  mouse button to accelerate.
- **P** pause, **M** mute, **R** restart, **Enter** to race.
- Cross the chequered start/finish line after 3 laps to finish. Off-track
  (grass/gravel) slows you down and throws sparks; orange boost pads on the
  straight give you a speed burst; bumping a rival costs you speed.

The HUD always shows LAP x/3, SPEED in km/h, RACE TIME, POSITION x/4, BEST LAP
and a live minimap of the ring with every car as a dot. Synthesised WebAudio
sound (engine hum pitched with speed, skid, boost whoosh, lap chime, finish
fanfare) with no audio files.

## Screenshots

`?shot=start|play|overtake|end` stages a deterministic scene from the real
race rules (same seed, same frame): the title screen over the whole ring,
mid-race, a close overtake on the straight, and the finish screen.

## Files

- `main.ts` — the Node 22 entry program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
- `game/index.html` + `game/src/` — the game itself, plain static files, no
  network requests: `config.js` (world, palette, track shape, cars, physics),
  `track.js` (the circuit spline, laps, boost pads), `cars.js` (grid, AI rivals,
  collisions, positions), `physics.js` (arcade driving), `input.js` (keyboard +
  mouse), `audio.js` (synth sound), `render.js` (canvas art, HUD, minimap,
  screens), `shots.js` (staged scenes), `main.js` (loop and state machine).
- `vendor/makefun-game.ts` — copied unchanged from the competition kit.
- `screenshots/` — four real renders of the game's own code (1280×720).

## License

MIT — see `LICENSE`.

## Credits

All art is procedural canvas drawing and all sound is synthesised WebAudio;
no assets are copied from any other game. The circuit, cars, names and palette
are original to this entry.
