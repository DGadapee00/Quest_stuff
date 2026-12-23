# Orbital Shop

Build an orbital rocket in a hangar, by hand and with a robot crew, then roll it out and fly it. Runs in a browser on a flat screen or a Meta Quest.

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
2. **Learn the hard parts.** The oxygen downcomer, engine design, injector, chamber and engine build are done step by step in the engine shop. There is a drawing, a blank work record and a library, and no checklist. Do steps in any order, or skip them. The game never says a step was wrong: tests can mislead you, and a missed step shows up later in a test, on the pad or in flight, traced back to where it happened. "Ask Ada" gives one hint. Once you hand a part in, the robots copy how you made it, mistakes included.
3. **Inspect.** Robots miss a size about one time in ten. Accept the part, send it back, or accept it anyway and take the risk.
4. **Assemble.** Steer parts in with the crane. Bolt the flange up with the torque wrench and leak test it.
5. **Roll out and launch.** The flight is worked out from the parts as built, and a failure names the size that caused it.
6. **Revert to the hangar,** take the bad part out, and try again.

## What is real and what is not

Real: sizes, tolerances, the order things go together, one-to-one scale, and the flight (gravity, air, two stages, steering to a 300 km orbit). The flange is the same part as in Flux's `site/rocket`.

Made up or simplified: the rocket is our own design, shop hours run at half a second each, how hard a cut can be and how leaks grow are tuned for play, and most parts are made only by robots. A size fails in flight at 1.25 times its tolerance.

In the engine shop, the library marks each page as NASA or as our own shop numbers. The NASA pages are shortened from these, all on ntrs.nasa.gov:

| Subject | Document |
|---|---|
| Lines and bellows | SP-8123 (19780008146), TM X-53173 (19650003708) |
| Saturn V oxygen lines | 19660021247 |
| Cleaning for oxygen | SP-3072 (19730006428) |
| Injectors | SP-8089 (19760023196) |
| Chambers | SP-8087 (19730022965) |
| Electroformed jackets | 19750002100, 19960035853 |

Weld heat, spring-back, bellows travel, plating limits, start timing, how long each fault takes to show, and the gas properties behind the engine design are our estimates. The cooling sums use textbook formulas (Bartz and Dittus-Boelter) and are good to maybe 15 percent. This is a game to learn from, not a work instruction.

## Where things are

| Folder | What |
|---|---|
| `src/sim/` | The rules. No graphics, all tested. `catalog.ts` lists every part and is the place to add one. |
| `src/sim/shop/` | Step-by-step work. One file per part lists its steps, settings and hidden faults. `library.ts` holds the reference pages. |
| `src/vr/` | Hands, mouse and in-world screens. |
| `src/world/` | The hangar, the stations, the pad. Each station draws one piece of `sim`. |

## Next

- Try it on a real Quest: comfort, reach, text size, frame rate, hand tracking. None of that is checked yet.
- More systems in the same depth: turbopump, tanks, valves and pressurization, wiring and avionics.
