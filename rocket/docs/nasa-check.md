# Is this how a real team would do it?

A comparison of the game's own rules (first read from the code in December 2026) with NASA documents (read in full text from ntrs.nasa.gov). Page numbers are pages of the PDF, not printed page numbers.

## The short answer

**The shop floor is close to real. The program around it was not, and has since been built.** The comparison below is what we found first. What changed is in the next section.

- **Building, loading and investigating:** strong. The order of work, the reasons and many of the numbers match NASA's.
- **The rocket's own numbers:** mostly sound, with four errors an engineer would catch. They are listed first below.
- **How a team gets from an idea to a rocket it trusts:** the weak part. The game designs once, builds once, tests once and flies. Real teams go round that loop several times, on hardware they never fly.

NASA's own count of launch failures says why this matters. Too little testing, weak systems engineering, and engineering and process mistakes together made up 63% of root causes. Hardware failures were under 9% (20180007301, p. 8). Most of our failures trace back to one badly done step on one part. That is good for teaching craft, but it gives the wrong picture of why rockets fail.

## What has been done about it

**The four errors.** All fixed, in the rules, the design book, the test stand and the tests.

| | Now |
|---|---|
| **A** | Stage 1's tanks are 10.7 m long, with room for gas. A new sum in the design book checks that it fits. |
| **B** | Two nozzles on one chamber: 24.5 kN with the short one, 26.5 kN with the long one. Each test asks for its own. |
| **C** | The turbine's gas is counted, with a sum for what it costs. Engine specific impulse is 312 s in vacuum for stage 1 and 336 s for stage 2, and the rocket can lift 285 kg. |
| **D** | The stand runs the full 255 s that stage 2 burns. |

**The missing steps.** Each is now a job in the game.

| Missing | Where it is now |
|---|---|
| Test articles that never fly, and redesign in cycles | Development room, "Engine". Three hidden faults out of five. Every change to the drawing starts the count again. |
| Qualify the design, then accept every unit | "Computer" (a twin takes the hard tests) and "Ten engines" (a short run of each) |
| Choose between concepts | "Which rocket" |
| A chain of reviews | "Requirements", "Preliminary", "Critical" and "Readiness", besides the flight readiness review. No flight tank or engine is started before the critical review. |
| Pogo | "Pogo": both notes on one chart, an accumulator to size and place, and the loop's margin |
| Flight loads, and shake and shock tests | "Loads" and "Computer" |
| Rehearse the count with propellant | The launch pad. Training will not light a rocket that has not been rehearsed. |
| Damage from flaws and cracks | "Cracks" |
| The calendar | 38 weeks is now one rocket, after its design is proven. The customer allows years for the proving. The game does not count those years. |

**Still simpler than the real thing.** Five engines and about thirty runs is a small program. The engine's faults are real ones, but where they show is our estimate, and so are the test levels, the loads and the prices. The reviews draw on a fixed set of lines. Slosh is only one entry in the loads, and sound is not in them.

## 1. Errors in our rocket, as first found

| | What the game says | What is wrong | Fix |
|---|---|---|---|
| **A** | Stage 1's tanks are 10 m long and 1.2 m across, and hold 9,400 kg | That much oxygen and methane takes 11.4 m³. A 10 m tank with 2:1 domes holds 11.0 m³. It is 104% full before leaving any gas space. NASA adds ullage to the tank volume (SP-8088, p. 26), and its worked example uses 3% (SP-125, p. 83). If the 10 m is only the straight part, the domes run into the interstage. | Make the tank about 10.7 m, or carry about 8,800 kg |
| **B** | On the stand, "the short sea-level nozzle" must show 26.0 ±0.5 kN and 340 s in vacuum | That nozzle is 174 mm across on a 52 mm throat: an area ratio of 11. Even a perfect one gives about 24.5 kN and 325 s. The interface sheet has a 640 mm nozzle, a ratio of about 150, which would give more than 26 kN. The two cannot be one engine with one thrust. | Two nozzles on one chamber: about 24.5 kN each for stage 1, 26 kN or more for stage 2. Tests that expect each one's own numbers |
| **C** | The engine runs on a gas generator, but its specific impulse is that of the chamber alone | The turbine's gas is thrown away at low speed. NASA keeps chamber and engine specific impulse apart for this reason (SP-125, pp. 209–210 and 404). For our pumps the turbine takes about 4% of the flow, and costs 2–3% of the specific impulse. That takes the most this rocket can lift from about 340 kg to about 290 kg. | Add the loss, and a sum for it in the design book |
| **D** | "A full burn of 60 s or more" proves the engine | Stage 2 burns for about 267 s and stage 1 for 130 s. The workshop firing stops at 180 s and the stand at 200 s, so a full stage 2 burn cannot be tested at all. NASA: "Test as you fly, and fly as you test" (Handbook, p. 121). | Ask for the full 267 s, and let the stand run longer |

The volume, nozzle and payload figures are our own calculations. B assumes a gas constant (γ) of 1.15 to 1.2. C assumes a turbine that is 40–50% efficient, with exhaust at 100–150 s in vacuum.

## 2. Program steps that were missing

Most important first.

| Real teams | The game then | NASA source |
|---|---|---|
| **Build test articles they never fly.** J-2X, an engine based on an older one, planned 223 engine tests on 9 development engines, plus 2 powerpacks. | One engine design, fired a few times. The first good one flies. | 20100021053, test plan list |
| **Qualify the design once, then acceptance-test every unit.** Two different questions: is the design good, and was this one built right? | One test answers both. The nine stage 1 engines are only fired together. | Handbook, p. 117 |
| **Redesign in cycles.** "Around three" at the least: one each for the preliminary, critical and certification reviews. The Shuttle had five. | The design book has one set of right answers. Nothing learned in test changes the design. | TP-2001-210992, p. 180 |
| **Choose between concepts first.** At least 80% of a program's lifetime cost is fixed by the concept chosen. | Payload, stages, propellants and engine count are already chosen. | TP-2001-210992, p. 169 |
| **Pass a chain of reviews:** requirements, preliminary design, critical design, test readiness, flight readiness. | One readiness review at the end. | Handbook, pp. 27, 34, 47 |
| **Stop pogo.** The fluid lines, engines and structure can shake each other until something breaks. The rule is to prove by analysis and test that it is stable. | Half there. You keep pipes from ringing at 35 Hz, and the stand shows a 20–40 Hz shake. But the loop between engine, pipe and tank is never explained or tested, and there is no accumulator to fit. | SP-8055, pp. 6 and 23; Saturn V manual, p. 19 |
| **Work out flight loads from wind, thrust, slosh, sound and shaking together,** then shake and shock test the parts to them. | The tank's flight load is handed to you. The flight computer is never shaken as a test. | TP-2001-210992, pp. 82 and 113; SP-8099 |
| **Rehearse the whole count with propellant.** | You can rehearse range safety and Moon trips, but not the launch count. | Saturn V manual, p. 203 (countdown demonstration test) |
| **Check for damage from past flaws and cracks:** how big a flaw can live, and will the proof test find it? | A flaw limit of 0.64 mm, given without a reason. | SP-8088, pp. 52–55 |

**The calendar is far too short.** The game's plan runs 38 weeks, with 4 for engine design and 4 to build and fire the first engine. J-2X, which started from a proven engine, was test-firing trial injectors in 2006–2007 and planned its first complete engine firing for January 2011 (20100021053). A small team moves faster than NASA, but not that fast. Either call the 38 weeks "one vehicle, after the design is proven", or add the development years before it.

The prices were not checked. NASA's papers do not give a fair match for a rocket this small.

## 3. What we get right

| Subject | Our game | NASA |
|---|---|---|
| **Loading oxygen** | Chill, slow, fast, then top up. Go fast before the level settles and the slosh rings knock loose. | Saturn V: 300 gpm to chill, 1,500 until the level settles, "and thus prevent structural damage", then 10,000, slowing at 95% (p. 69) |
| **Geysering** | Bubble helium through the line, and stop before launch | The same, for the same reason (p. 69) |
| **Tank buckling** | Uses 0.33 of the perfect value, and says NASA's curve gives 0.40 | SP-8007's curve gives 0.404 for this tank (p. 41) |
| **Strength factors** | 1.4 on flight loads, 1.25 proof | 1.4 on ultimate for engines, 1.2 on proof (20060007807, Table 1). Vehicle tanks 1.25–1.5 on ultimate (SP-8088, p. 63) |
| **Pump pressure** | Chamber, injector, cooling jacket and lines, added up | The same sum (SP-8107, p. 113) |
| **Test order** | Igniter, turbine, pumps, powerpack, engine, then stage | Parts first, then the pump system, then the engine (SP-8107, pp. 110–111). Shuttle's engine skipped ahead, and failures cost more (20060024932, p. 4) |
| **Flight termination** | Two receivers, two batteries, nothing shared | Dual redundant on every powered stage (Saturn V manual, pp. 8 and 16) |
| **Performance margin** | Can lift 285 kg for a 150 kg job | At least 20% at the end of concept design (p. 173) |
| **After a failure** | Nothing flies until the cause is settled with evidence | Every anomaly "must be thoroughly understood and convincingly explained" (20060007807, lesson 5) |

## 4. What we said to build next

1. **Fix A to D.** Small changes, and they are errors, not shortcuts.
2. **A development engine.** Build one to break. Fire it past its limits, find a real design problem, change the design sheet, and fire again. Only then build flight engines, each with its own short acceptance firing.
3. **Real reviews.** Preliminary and critical design reviews where a board asks for evidence, and where what you learned in test changes the design.
4. **Pogo.** Find the line's note and the structure's note, see them meet as the tanks empty, and fit an accumulator.
5. **Shake and shock tests** for the flight computer and other boxes, and a **wet dress rehearsal** at the pad.
6. **A concept choice at the start:** two or three rockets that could do the job, compared on mass, cost and risk.

Items 2 and 3 would do the most to make it feel like a real program.

## Limits of this check

- NASA's documents are mostly about big, often crewed, government rockets. A small company does less paperwork and accepts more risk. It still builds development engines, qualifies designs and rehearses.
- This compares documents with the game's rules. No working rocket engineer has reviewed it.
- The numbers inside each of the 290 workshop steps were not rechecked one by one.

## Documents used

| Short name | NTRS number |
|---|---|
| Systems Engineering Handbook, SP-2016-6105 Rev 2 | 20170001761 |
| Launch Vehicle Design Process, TP-2001-210992 | 20010066713 |
| Launch vehicle failure causes and prediction | 20180007301 |
| Testing for the J-2X Upper Stage Engine | 20100021053 |
| Structural requirements for engines (NASA-STD-5012 background) | 20060007807 |
| Lessons learned from engine programs (REIMR) | 20060024932 |
| Design of Liquid Propellant Rocket Engines, SP-125 | 19710019929 |
| Turbopump systems, SP-8107 | 19750012398 |
| Metal tanks, SP-8088 | 19750004950 |
| Buckling of cylinders, SP-8007 Rev 2 | 20205011530 |
| Pogo, SP-8055 | 19710016604 |
| Combining ascent loads, SP-8099 | 19730003170 |
| Saturn V Flight Manual, SA-503 | 19750063889 |
