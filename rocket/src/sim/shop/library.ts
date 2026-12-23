import type { RecipeId } from './process';

/** Pages on the shelf. NASA pages are shortened in our words. Pages marked "shop" are our own numbers. */
export interface Page { title: string; source: string; says: string[] }
const LINES = 'NASA SP-8123, Liquid rocket lines, bellows, flexible hoses, and filters (1977)';
const INJ = 'NASA SP-8089, Liquid rocket engine injectors (1976)';
const CHAM = 'NASA SP-8087, Liquid rocket engine fluid-cooled combustion chambers (1972)';
const PLATED = 'NASA reports 19750002100 and 19960035853, electroformed and high-aspect-ratio chambers';
const SHOP = 'Shop handbook. Our own estimates, not NASA numbers';
const oxygen: Page = { title: 'Clean for oxygen', source: 'NASA SP-3072, cleanliness of liquid propellants (1972)', says: ['Use at least 100 mL of solvent per square foot for the rinse you count. Less tells you nothing.', 'Level 4, main propulsion, most allowed per square foot: 1000 particles of 25 to 50 microns, 100 of 50 to 100, 20 of 100 to 180, 5 of 180 to 350, none larger. Residue 1 mg.', 'Inspect under ultraviolet light, 3200 to 4000 angstroms. Many oils glow.', 'Dry with filtered gas and watch its dew point. Bag the part straight away.'] };
const testing: Page = { title: 'Proof and leak tests', source: LINES, says: ['Proof test every piece, with liquid. Use distilled or de-ionized water.', 'Pressure: 1.2 times operating with transients, or 1.5 times operating, whichever is greater. Five cycles, two minutes each.', 'Dry it thoroughly before the leak test. Water seals small holes.', 'Leak test at operating pressure, under water, five minutes, no bubbles. Nitrogen for dense fluids, helium for light ones.', 'Do not use soap solution. It can cause stress corrosion.'] };

export const LIBRARY: Record<RecipeId, Page[]> = {
  downcomer: [
    { title: 'Metals', source: LINES, says: ['Titanium is not used with oxygen. A sharp impact can light it.', 'Alloy 321 corrodes where chlorides sit on it. Some bellows failed from the salt in a sweaty palm.', 'Bar stock can hold long threads of slag that leak from end to end. Use vacuum-melted metal or forgings.', 'Make the bellows and the line from similar metals, so they can be welded.'] },
    { title: 'Bellows', source: LINES, says: ['Keep the wall at 0.010 in or more. The crowns thin about 10% when rolled and 5% when formed with pressure.', 'Plies are held at the neck by a resistance weld. Trim through the middle of that weld, or the plies separate in the next one.', 'Flow over open folds makes them vibrate and crack. A smooth liner stops it. It is fixed at one end only.', 'Hold a bellows with a strongback and a cover whenever it is handled. Hang a red flag on it. Remove it before flight.'] },
    { title: 'Saturn V oxygen lines', source: 'NASA contractor report 19660021247 and the feed line pages of SP-8123', says: ['The first stage oxygen lines ran through tunnels in the fuel tank. Each had to take up movement from cold, pressure, bending and the turning engines.', 'A long line of standing oxygen warms, boils and throws its contents up into the tank. That is a geyser. The liquid falling back can burst the line.', 'Insulation slows it. Helium bubbled in low down keeps the column moving and cool.'] },
    testing, oxygen,
    { title: 'Welding thin stainless', source: SHOP, says: ['For 0.035 in wall: 5.5 to 9 amps for each inch per minute of travel. Below that it does not join. Above that it sags inside.', 'Your hand moves in shop time: a 27 minute seam takes about 12 seconds here. The panel shows the real speed.', 'Shield the back with argon until the outlet reads under 50 ppm of oxygen.', 'Clean the edges with acetone and a stainless brush.', 'A tube in the expander springs back 0.014 in.'] },
    { title: 'Cold and bellows travel', source: SHOP, says: ['From 70 °F to -297 °F, stainless shrinks 0.28% and aluminum 0.41%.', 'Each fold moves 0.055 in at 0.016 in wall, and less if thicker.', 'Too many folds and the bellows squirms sideways under pressure. Stay at 15 or fewer.', 'Press it in by half the shrinkage when warm. It then works half squeezed and half stretched.', 'Inconel 718 needs 8 hours at 1325 °F to get its strength. Do not bake 321.'] },
  ],
  design: [
    { title: 'Thrust and flow', source: SHOP, says: ['Thrust = pressure × throat area × 1.875 in vacuum for this nozzle.', 'Methane and oxygen do best between 3.2 and 3.6 to 1 by weight.', 'Every 1% of fuel spent on film cooling costs about 0.3% of specific impulse, and cools the gas at the wall by about 4.5%.'] },
    { title: 'Cooling the throat', source: PLATED, says: ['Tall, narrow channels, five to eight times as deep as wide, cut the wall temperature by about a quarter.', 'They cost pressure. That is the trade.', 'More channels means thinner ribs. The ribs hold the jacket on.'] },
    { title: 'Copper', source: SHOP, says: ['Copper-chromium-zirconium goes soft above about 800 K.', 'A thicker wall is stronger and hotter. Heat has further to go.'] },
    { title: 'Chug and screech', source: INJ, says: ['Chug is slow and comes from the feed line. Concentric-tube elements need an injector drop of at least 5% of chamber pressure. Others need 10 to 25%.', 'Screech is fast and comes from sound in the chamber. It can melt an engine in seconds.', 'Cavities around the injector soak it up when they are tuned to the tone.'] },
    { title: 'Tuning a cavity', source: SHOP, says: ['Depth = speed of sound ÷ (4 × tone).', 'The gas in the slot is cooler than the flame. Take 1000 m/s.', 'Within 15% is close enough.'] },
  ],
  injector: [
    { title: 'Holes and burrs', source: INJ, says: ['Drill from the outlet side and burrs form at the inlet. Drill from the inlet side and they form at the outlet.', 'A burr or a rounded edge can change the flow by 15%.', 'Spark erosion with a spinning electrode gives the most even holes. If you drill, use a bushing.', 'Make holes at least four diameters long, or the flow flips on and off the wall.', 'Polishing can fold a burr back into the hole. Push a rod through and polish again.'] },
    { title: 'Keeping propellants apart', source: INJ, says: ['Leave at least 0.100 in of solid metal between oxygen and fuel, or use two joints with a vent between them.', 'Use a vacuum-melted forging and inspect it with ultrasound before cutting.', 'Never rely on one seal.'] },
    { title: 'Concentric tubes', source: INJ, says: ['Flare the oxygen post by 5 degrees at most, or the flow lets go of the wall.', 'Setting the post back about one post diameter helps mixing. More burns the sleeve.', 'A post off center throws a streak at the chamber wall. Straighten them after brazing.'] },
    { title: 'Porous face', source: INJ, says: ['Do not braze it. The filler soaks in and closes the pores.', 'Use small welds. A large one blocks the cooling flow and burns.', 'Cut it by spark erosion. Machining smears the surface shut.', 'Leave a gap for it to grow when hot.'] },
    { title: 'Furnace brazing', source: CHAM, says: ['Keep gaps under 0.004 in.', 'Use hydrogen with a dew point below -65 °F. Argon is for the end, below 500 to 700 °F.', 'Fingerprints, tape residue, grinding dust and lead from hammers all spoil the joint.', 'Chlorinated solvents attack alloy 347.'] },
    { title: 'Braze and post data', source: SHOP, says: ['Nickel-gold filler melts at 1740 °F. Go 20 to 150 °F over, hold 4 to 40 minutes. Copper melts at 1981 °F. Silver solder is not for this heat.', 'Give it at least 0.001 in, or none gets in.', 'A post takes three bends before its root cracks.', 'Rounded and polished entrances give Cd 0.75. Flow = Cd × area × √(2 × 1141 kg/m³ × drop).'] },
    { title: 'Flow testing', source: INJ, says: ['Flow it against back pressure. In open air the stream lets go of the hole and the numbers are wrong.', 'Look at each stream as well as the total.'] },
    testing, oxygen,
  ],
  chamber: [
    { title: 'Growing a jacket', source: PLATED, says: ['Mill channels in a copper liner, fill them with wax, make the wax conduct with silver, then plate nickel over everything.', 'Activate the copper by anodic cleaning in sulfuric acid, then get it into the bath at once.', 'One chamber came apart because the ribs were not activated properly. Nickel salt crystals were found in the joint.', 'Plate a test bar in the same bath and pull it.', 'All the filler has to come out. Melt it, then flush with solvent.'] },
    { title: 'Joining to plated nickel', source: PLATED, says: ['Arc welding cracked thin plated nickel.', 'Electron beam welds put in far less heat and held.'] },
    { title: 'Testing', source: CHAM, says: ['Proof test about 20% above the highest operating pressure.', 'Leak test at about three quarters of the proof pressure.', 'Check every passage for blockage with air, one at a time.'] },
    { title: 'Plating numbers', source: SHOP, says: ['Nickel: 19 amp-hours per square foot for each 0.001 in.', 'Above 50 amps per square foot it comes out dark and brittle.', 'Switch the current off and a skin forms. The next layer will not stick to it.', 'Plated nickel shrinks a 52 mm throat by about 0.15 mm. Honing it back takes copper off the wall.', 'Shave the wax flush. Silver goes on the wax only.', 'Wax runs at 200 °F and drains in 6 hours.'] },
    testing, oxygen,
  ],
  s2Engine: [
    { title: 'Start and stop', source: SHOP, says: ['Copper burns in hot oxygen. Bring the fuel in first, by 100 to 300 ms.', 'Longer than that and fuel pools. Then it lights all at once.', 'Have the spark running at least 100 ms before anything arrives.'] },
    { title: 'Chill and purge', source: SHOP, says: ['Chill until the bleed runs clear liquid. A pump that swallows gas overspeeds.', 'Purge the oxygen side with dry nitrogen. Shop air carries water and oil.', 'After a firing, blow warm nitrogen through for 20 minutes. Burned methane leaves water.'] },
    { title: 'Reading an engine', source: SHOP, says: ['Green in the exhaust is copper. Stop.', 'A blue streak on the wall means oxygen has been touching it.', 'A 5 second burn proves it lights. It says nothing about the next minute.'] },
    { title: 'Seals', source: LINES, says: ['Use many small bolts, close to the seal.', 'Tighten evenly, so the faces close flat.'] },
    testing,
  ],
};
