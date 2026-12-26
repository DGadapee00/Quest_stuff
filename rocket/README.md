# Orbital Shop

## [▶ Play it now](https://dgadapee00.github.io/Quest_stuff/)

Build an orbital rocket in a hangar, by hand and with a robot crew, then fly it to Earth orbit or to the Moon. Runs in a browser on a flat screen or a Meta Quest.

```sh
npm ci
npm run dev      # http://localhost:5173
npm test         # the rules, the machines and the flight
npm run smoke    # plays the built game fifteen ways, some in an emulated Quest 3 (needs Playwright)
npm run build
```

## Play it on a Quest

Open <https://dgadapee00.github.io/Quest_stuff/> in the Quest browser and press Enter VR. It is rebuilt whenever `main` changes.

### Through a PC with a graphics card

This is the best-looking way to play. The PC draws, and the headset shows it over a cable or Wi-Fi.

1. On the PC, install the Meta Horizon Link app (it used to be called Meta Quest Link), and plug the headset in.
2. In that app's settings, under General, set it as the active OpenXR runtime. This is what lets the browser find the headset.
3. In the headset, turn on Link from quick settings.
4. On the PC, open <https://dgadapee00.github.io/Quest_stuff/> in Chrome or Edge, and press Enter VR.

The button at the top left should say **Picture: Ultra**. If it names a built-in chip such as Intel instead, Windows is running the browser on the wrong one. Open Settings, System, Display, Graphics, add your browser, choose High performance, and restart it.

Ultra gives every ceiling lamp its own soft shadows, light that bounces, reflections of what is really there, lit dust, and a sky, grass and trees outside. It is on by default for an RTX 2060 or better, or a Radeon or Arc of about that strength. It draws a little less sharply when the card falls behind. The headset by itself gets a lighter picture.

### Your own copy

To run your own copy: VR needs HTTPS or `localhost`. With the headset plugged in and developer mode on, run `npm run dev`, then `adb reverse tcp:5173 tcp:5173`, and open `http://localhost:5173` in the Quest browser. Or put `dist/` on any HTTPS host.

## Getting about

You go everywhere on foot. Walls, benches and machines are solid. A machine wakes when you step up to it. A line on the floor leads to your next job, or to wherever you last asked to go. The big door leads to the launch pad. The blue doors lead to the test stand and the flight room, and back.

- **Screen:** W, A, S and D walk, Shift runs, drag to look. E steps off a cart. The arrow keys, R and F work the crane.
- **Headset:** left stick walks, hold X to run, right stick turns, Y steps off a cart. Trigger or grip grabs, presses and turns. The edges of the view darken while you move, which helps with motion sickness.

**What do I do now?** The orange button at the top of the screen always says your next step, and pressing it takes you there. **Path** shows every step from the letter to launch, in nine chapters. In the headset it is the first page of the board, and “Next step” is on your left wrist.

**Your first ten minutes.** Read the letter, press **Train me: start here**, then cut a bar of the tank metal and break a sample of it. The paperwork comes after that, and the design book uses the strength you measured. Either job can be skipped.

**Every machine shows you the next control.** An orange ring marks the wheel, lever or button to use, and one line says how far and why. That goes for the lathe and the mill too. Turn it off with **Pointing: on** on the machine's card, or **Hide** on the lathe and the mill. It stays off until you ask for it again.

**Stuck at a bench?** Every step shows a tip before you start. **Look it up** opens the library page for that step, **Stuck? Show me** sets the dials to something that works, and **What next?** goes to the step that comes after. Settings that depend on a measurement still need you to measure.

**The guide** follows you about and opens at the page for whatever you are standing at: how to run each machine, the order of steps for each part, how to read the P&ID, what each line under Interfaces means, and a word list you can search. Press H, or **Guide**. In the headset, click the left stick or press the button on your left wrist.

**Map** (or M) lists every place, for skipping a long walk. "Always jump" there turns walking off. **Picture**, beside it, changes how much the graphics card draws. If a computer screen goes black or runs slowly, press it for a lighter one.

The part on the workshop bench, and the loose pieces of the valve, pump and engine, can be picked up and turned any way, with one hand or two. With a mouse: drag, Shift-drag, and the wheel to bring it nearer.

## Real machines

Every machine in the shop is based on a real one. [docs/machines.md](docs/machines.md) lists them, what each can do, where ours differs, and the source.

## The loop

A new game starts in the **program office**. Choose training, or open the whole shop and do anything in any order. In training:

- Walk the building, twelve stops with a question at each.
- Do every job yourself, or take one seat on a team: propulsion, tanks and structures, fluid systems, avionics, or systems engineering. Computer-run specialists fill the other seats. They build and test their own parts, ask you for the numbers they need, and hold you to theirs. A number that is a little wrong is not caught until the hardware finds it.
- Stuck? “Give up” beside any calculator writes the answer in and shows the working, and one button fills in the whole design book. Every sum, both plans, every development step, the engine design and the bracket have a “Show me” button.
- Fill in the design book: fourteen sums that size the rocket, from the speed it needs to the margin it has. Every sum shows its formula and what each letter means, and has a scientific calculator beside it. Press a number in the facts to use it.
- In the **development room**, prove the design before any flight metal is cut. Eleven steps, each signed:
  - **Pick a rocket.** Four could do the job on paper. Choose one, and say what rules out each of the others.
  - **Four reviews**: requirements, preliminary design, critical design and test readiness. You are the one reading, and some of what is in front of you is wrong.
  - **Loads, cracks and pogo.** Add up what the wind and engines do to the tank, work out how big a crack may live in the turbine, and fit a can of gas so the oxygen line never rings with the body.
  - **Engines built to be broken.** Three things are wrong with the engine design and nobody knows which. Run it away from its normal settings until they show, change the drawing, and start the count again.
  - **Two flight computers.** One is tested until it is worn out, so that the other can be trusted. Then ten flight engines, one of which should not fly.
- Choose the evidence for 22 requirements, and put the build in an order that finishes on time.
- Sign on for each part before you make it: three questions and a sum. A miss gives you new numbers.
- In the **engineering office**, before metal is cut: draw the bracket that holds the oxygen line and prove it, and read both sides of 25 interface lines to find the ones that clash. Before launch: test the flight code and get a licence from the range.
  - **The bracket** starts as a poor sketch. You pick its shape and metal, work out the load, choose how the model is held and how fine it is, and solve it. Another engineer asks about the mesh, the supports, a sum by hand and the margin. A sharp corner never settles, however fine the mesh.
  - **The flight code** came from the last program and has four bad lines. Nine test cases, on a desk computer or in the real box, show what each does.
  - **The range** wants a direction, abort lines and few enough people in the way. You also rehearse at the switch that ends a flight.
- Before launch, a readiness review asks for the record behind every requirement.

1. **Make parts.** Turn the oxygen flange on the lathe, then find its middle and drill its six bolt holes on the mill. Solder the flight computer, or tell a robot to do it.
   The lathe's blank starts off center, and its readout is wrong until you skim, measure and set it. Spindle speed, coolant, tool wear, heat and how hard you push all show in the size and the finish. The bench has iron heat, a tip that goes black, flux, static and a ground pin that will not get hot. The flange bolts want the right grease, steps, a star, and more laps than you think.
   The oxygen and methane lines are welded with a TIG torch in your hand. Grind the tip, set the gas, tack the joint, wait for the puddle, keep the arc short, dip the right rod, ease the pedal off and hold still until the gas stops. In a headset the grip holds the torch and the trigger is the pedal. With a mouse, up is a longer arc, the wheel (or − and =) is the pedal, and Space dips the rod.
   **See what you are setting.** Every machine has a close-up screen that follows its tool: the pin over the seam, the nozzle over the plate, the rod over its hole. Drag the picture to look round it, press + or roll the mouse wheel to go in. Each control shows its own setting. Roll the mouse wheel over a control for one mark at a time, and hold Shift to go finer. Spindles, pumps and rams take time to get where you sent them.
   **Practice on any machine.** 31 machines stand in numbered places in the building. Walk up to one, or press "Machines", and run it on scrap. Afterwards the trainer says what you left behind. On real parts nobody does. All but the four along the back wall of the machine shop (pocket mill, drill and tap, bridge mill, inspection) also have a real job on the rocket, and what you leave behind there flies. The tensile tester, flow bench and scanner only measure, but run badly they give you a wrong number that looks right. Each has a close-up that shows the metal changing as you work it, redrawn as often as your computer can manage.
   "Ada, go work on the structures" works typed, on the board, or spoken where the browser can listen.
2. **Learn the hard parts.** Sixteen systems are done step by step in the workshop: tanks, oxygen and methane lines, helium pressurization, engine design, injector, chamber, turbopump, main valve, gas generator, engine build, engine steering, interstage, power and wiring, guidance and control, and the fairing. That is 290 steps, and 88 of them are done by hand or on a machine. There is a drawing, a blank work record and a library, and no checklist. Do steps in any order, or skip them. The game never says a step was wrong: tests can mislead you, and a missed step shows up later in a test, on the pad or in flight, traced back to where it happened. "Ask Ada" gives one hint. Once you hand a part in, the robots copy how you made it, mistakes included.
   **Some jobs take a feel for them.** You lay up the tank bulkhead, tap it for loose glue and pump it down until the needle tells water from a leak. You press the valve ball home, weigh separation springs and pair them across the ring, bring eight bolts down evenly with a click wrench, chill the pumps until the glass runs clear, and steer an engine with a stick to see which way it really goes.
   The **test lab** breaks samples of twelve materials cold, hot, welded, in salt water and in liquid oxygen, before you choose one.
3. **Inspect.** Robots miss a size about one time in ten. Accept the part, send it back, or accept it anyway and take the risk.
   **Test it on the stand,** behind the building: igniter, turbine, oxygen pump, methane pump, powerpack, engine, tank loads, then the whole stage held down. Each test goes like this:
   - Work out the loads on the stand. There are 26 sums with free-body diagrams, from leg forces and buckling to pump inlet pressure.
   - Line up the valves on a live piping and instrument diagram. The hand valves are turned at the stand, before the area is cleared.
   - Purge, fill, chill and pressurize. Set the red lines, the run time and the ignition timing. Nothing warns you about what you left out.
   - Fill, bleed and purge valves open part way, from levers on the desk or from the drawing. Fill a warm tank gently. Bleed until clear liquid comes out, because the pump stays warm after the gauge goes cold. Packing can drip once it is cold: watch the gauges, vent, and walk out to take up the nut. Range time is limited.
   - Run it, then work out thrust, mixture, efficiency or stress from your own recording. Every gauge has a zero shift to take off.
   - Sign that it meets the requirement, or that it does not. The readiness review reads what you signed.
4. **Assemble.** Move parts from their bays on carts, stands and the overhead crane, by the marked aisles. Steer them in. Bolt the flange up with the torque wrench and leak test it.
5. **Roll out, load and launch.** Every valve and switch at the pad is yours. Chill, fill, bubble, pressurize, go to batteries, arm, and choose how long to hold down. In training, a new rocket is rehearsed first: load it, stop the count at ten seconds, and read what would have happened. The flight is worked out from the parts as built, and 35 instruments record it as it happens. If it is lost you are told only what a camera would see.
6. **Find out why.** Nobody names the bad part. In the investigation room you mark the reading that moved first, send pieces to the lab, read how each part was made, and tell the review board what failed, in which part, and which job left it that way. They fly your story and send it back with the number that does not fit. Then they offer another cause, and you find the reading that rules it out. No launch until it is settled. Failures on the test stand work the same way. A hired expert will tell you, for $180k, after three tries. Then take the bad part out and try again.
7. **Mind the money.** You start with $40M. A rocket is about $12M, and a test is a few thousand. Lose two or three rockets and the program closes.
8. **Fly for customers.** In the flight room, sign for one of seven jobs, from a 150 kg satellite to landers in the class of Peregrine, Griffin and Blue Moon Mark 1. Choose the launch site, the size of the rocket, the propellant, the burns and how the lander is set up. Rehearse for $25k. Then fly it: the guidance you built decides how far off course the ship starts, you nudge it once on the way, and you watch the landing from the ground.

## What is real and what is not

Real: sizes, tolerances, the order things go together, one-to-one scale, and the flight (gravity, air, two stages, steering to a 300 km orbit). The flange is the same part as in Flux's `site/rocket`.

The trip to the Moon is worked out from the pull of the Earth and the Moon at true sizes and distances, in one flat plane, with the Moon on a circle. The last 15 km down are flown by the lander's own computer, at 1.62 m/s² and with no air. Peregrine's launch mass (1283 kg), Griffin's cargo (625 kg) and Blue Moon's mass, cargo and height (21,350 kg, 3000 kg, 8 m) are published figures. Griffin's launch mass, all empty weights and engine figures, the landing sites and every price are our guesses.

A size 1 rocket lifts about 340 kg, so Moon jobs need a bigger one. A bigger rocket is the same drawings, scaled up. You build the small one in the hangar, and the pad shows the full size. That is a shortcut: real engines do not scale that simply.

Made up or simplified: the rocket is our own design, shop hours run at half a second each, how hard a cut can be and how leaks grow are tuned for play, and most parts are made only by robots. A size fails in flight at 1.25 times its tolerance.

In the workshop, the library marks each page as NASA or as our own shop numbers. The NASA pages are shortened from these, all on ntrs.nasa.gov:

| Subject | Document |
|---|---|
| Lines and bellows | SP-8123 (19780008146), TM X-53173 (19650003708) |
| Saturn V oxygen lines | 19660021247 |
| Cleaning for oxygen | SP-3072 (19730006428) |
| Injectors | SP-8089 (19760023196) |
| Chambers | SP-8087 (19730022965) |
| Electroformed jackets | 19750002100, 19960035853 |
| Turbopumps, turbines, pumps, seals, bearings | SP-8107 (19750012398), SP-8110 (19740026132), SP-8109 (19740020848), SP-8121 (19780022641), SP-8048 (19710018535) |
| Tanks and friction stir welding | SP-8088 (19750004950), 19980201001 |
| Valves, regulators, pressurization | SP-8097 (19740018866), SP-8080 (19740002611), SP-8112 (19760015212) |
| Buckling of thin tanks | SP-8007 (19690013955) |
| Separation and venting | SP-8056 (19710019510), SP-8060 (19710018690) |
| Loading and countdown | Saturn V flight manual SA-503 (19750063889) |

The mill's drill feeds, the tube bender's spring-back, and which way round the valve, pump and injector pieces go are our own shop design, not from a NASA drawing.

The test stand uses textbook formulas for loads, choked flow, pump head and thrust, with the usual instrument letters. The stand itself, where hardware lets go, how fast trouble grows, its boil-off and chill times and the price of each run are our estimates. So are how fast a puddle grows, how long an arc can be before air gets in, the lag between a line gauge and the metal behind it, the packing that shrinks and the price of range time.

One model runs the whole flight, so a fault in one place shows up in others: a seal leak warms its drain long before the pump goes, and a low pump speed drops the chamber pressure, the thrust and the climb. There are 52 ways to fail. Each leaves its own trace, and the tests check that every one can be told from its nearest look-alike. The relations are simple textbook ones. How far each reading moves, how quickly, what the lab finds and what it costs are our estimates.

The building follows how real ones are laid out: parts move one way, clean work is walled off, and the rocket is joined lying down. Its size and machines are our own. The machines' cutting speeds, bend allowances and pressures are handbook-style. How fast tools wear, how far a bolt slackens its neighbors and how likely each slip is are our estimates.

Weld heat, spring-back, bellows travel, plating limits, start timing, how long each fault takes to show, and the gas properties behind the engine design are our estimates. So are all prices, the lab's numbers (round, handbook-style), and most of engine steering, wiring, guidance and composite work, which come from common practice and not from a NASA document. The cooling sums use textbook formulas (Bartz and Dittus-Boelter) and are good to maybe 15 percent. This is a game to learn from, not a work instruction.

The engineering office calculates for real:

- **Stress.** `fem.ts` meshes your drawing with six-node triangles and solves plane stress. The tests compare it with beam theory (within 1%) and with the textbook peak beside a hole in a plate (within 2%). It is flat and linear: no bolt preload, contact, plastic flow or 3D bending. The factors, 1.25 on yield and 1.40 on ultimate, are NASA's for hardware that is tested and then flown (NASA-STD-5001, as tabled in [JSC 65828](https://ntrs.nasa.gov/citations/20110023499)). The load, the frequency limit, the weight budget and the fatigue lines are our estimates.
- **Flight code.** Nine lines run against a simple simulated rocket: rigid body, one bending mode, a nozzle with limits. Two bugs follow real losses: a number too big for 16 bits ([Ariane 501](https://www.esa.int/Newsroom/Press_Releases/Ariane_501_-_Presentation_of_Inquiry_Board_report)) and pounds read as newtons ([Mars Climate Orbiter](https://llis.nasa.gov/llis_lib/pdf/1009464main1_0641-mr.pdf)). The rocket's numbers are ours.
- **Range safety.** Where it would come down is worked out from the path this rocket flies. The limits are the FAA's in [14 CFR 450.101](https://www.law.cornell.edu/cfr/text/14/450.101): 1 × 10⁻⁴ hurt per launch for everyone, 1 × 10⁻⁶ for any one person. Failure rate, debris area, the coast, town sizes and the turn model are rounded estimates, and nothing past the western Atlantic is counted. Never plan a flight with it.
- **Interfaces.** The 25 lines are made up. The unit conversions in them are checked by a test.

## Where things are

| Folder | What |
|---|---|
| `src/sim/` | The rules. No graphics, all tested. `catalog.ts` lists every part and is the place to add one. |
| `src/sim/plant.ts`, `modes.ts` | The rocket's instruments, and the ways it can fail. |
| `src/sim/inquiry.ts`, `clues.ts` | The investigation: what the lab can find, and how the board checks a story. |
| `src/sim/walk.ts` | The floor map: what is solid, and the way round it. |
| `src/sim/shop/` | Step-by-step work. One file per part lists its steps, settings and hidden faults. `library.ts` holds the reference pages. |
| `src/sim/path.ts` | The one path through everything, and what comes next. |
| `src/sim/manual/` | The pages of the guide and its word list. |
| `src/sim/reference.ts` | The real machine behind each of ours. |
| `src/sim/office/` | The design book, test plan, build plan, sign-ons and readiness review. |
| `src/sim/eng/` | The engineering office: `fem.ts` is the stress solver, `bracket.ts` the part, `icd.ts` the interfaces, `code.ts` the flight code and the rocket it flies, `range.ts` the path and who is under it. |
| `src/sim/formulas.ts` | The formula for every sum, in LaTeX. `npm run formulas` typesets them with MathJax (Apache 2.0) into `src/world/formulas.json`, so the game carries only the outlines. |
| `src/sim/office/team.ts`, `src/sim/specialists.ts` | The five seats, what they ask of each other, and the specialists at work. |
| `src/sim/worked.ts` | Every sum worked through, for the “Show me” button. |
| `src/sim/stand/` | The test stand: `articles.ts` lists the tests and their sums, `pid.ts` is the drawing, `day.ts` runs one test. |
| `src/sim/space/` | Missions, the path to the Moon and the landing. |
| `src/vr/` | Hands, mouse and in-world screens. |
| `src/world/` | The hangar, the stations, the pad. Each station draws one piece of `sim`. `surface.ts` adds scratches, chipped paint, dirt and the wet floor. `lamps.ts` works out the building's light and shade once at the start. `post.ts` is the camera lens on flat screens. `problem.ts` sets out a sum with its formula and the calculator. |

## Pictures

The Earth, cloud and Moon maps in `public/space/` are NASA imagery in the public domain, shrunk. They came by way of the npm packages `three-globe` and `globe.gl`.

## Next

- Try it on a real Quest: comfort, reach, text size, frame rate, hand tracking. None of that is checked yet. The night lighting has not been timed on a real headset or graphics card either. If the game runs slowly it gives things up by itself: first the mirror in the floor, then the lens effects, then shadows and fine wear. The lamps stay. In a headset there is no floor mirror and no lens effect.
