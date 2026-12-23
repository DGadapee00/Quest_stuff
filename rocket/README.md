# Orbital Shop

Build an orbital rocket in a hangar, by hand and with a robot crew, then roll it out and fly it. Runs in a browser on a flat screen or a Meta Quest. Version 0.1 is the whole loop, kept rough on purpose: mechanics first, looks later.

```sh
npm ci
npm run dev      # http://localhost:5173
npm test         # the rules, the machines and the flight
npm run smoke    # plays the built game with a mouse and in an emulated Quest 3 (needs Playwright)
npm run build
```

## Play it on a Quest

VR needs HTTPS or `localhost`. With the headset plugged in and developer mode on, run `npm run dev`, then `adb reverse tcp:5173 tcp:5173`, and open `http://localhost:5173` in the Quest browser. Or put `dist/` on any HTTPS host.

Trigger or grip grabs, presses and turns. Left stick walks, right stick turns.

## The loop

1. **Make parts.** Turn the oxygen flange on the lathe, solder the flight computer, or tell a robot to do it. "Ada, go work on the structures" works typed, on the board, or spoken where the browser can listen.
2. **Inspect.** Robots miss a size about one time in ten. Accept the part, send it back, or accept it anyway and take the risk.
3. **Assemble.** Steer parts in with the crane. Bolt the flange up with the torque wrench and leak test it.
4. **Roll out and launch.** The flight is worked out from the parts as built, and a failure names the size that caused it.
5. **Revert to the hangar,** take the bad part out, and try again.

## What is real and what is not

Real: sizes, tolerances, the order things go together, one-to-one scale, and the flight (gravity, air, two stages, steering to a 300 km orbit). The flange is the same part as in Flux's `site/rocket`.

Made up or simplified: the rocket is our own design, shop hours run at half a second each, how hard a cut can be and how leaks grow are tuned for play, and most parts are made only by robots. A size fails in flight at 1.25 times its tolerance.

## Where things are

| Folder | What |
|---|---|
| `src/sim/` | The rules. No graphics, all tested. `catalog.ts` lists every part and is the place to add one. |
| `src/vr/` | Hands, mouse and in-world screens. |
| `src/world/` | The hangar, the stations, the pad. Each station draws one piece of `sim`. |

## Next

- Try it on a real Quest: comfort, reach, text size, frame rate, hand tracking. None of that is checked yet.
- More work by hand: weld the tanks, build an engine, place parts on the circuit board.
- Then the looks.
