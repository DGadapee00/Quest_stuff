import type { PartId } from '../catalog';
import { chamber } from './chamber';
import { design, PAPER_KEYS } from './design';
import { downcomer } from './downcomer';
import { engine } from './engine';
import { fairing } from './fairing';
import { fuelLine } from './fuel-line';
import { gasgen } from './gasgen';
import { gnc } from './gnc';
import { harness } from './harness';
import { injector } from './injector';
import { interstage } from './interstage';
import { press } from './press';
import type { Notes, Recipe, RecipeId } from './process';
import { pump } from './pump';
import { tank } from './tank';
import { tvc } from './tvc';
import { valves } from './valves';

export const RECIPES: Record<RecipeId, Recipe> = { s1Tank: tank, downcomer, fuelLine, press, design, injector, chamber, pump, valves, gasgen, s2Engine: engine, tvc, interstage, harness, gnc, fairing };
export const isRecipe = (id: string): id is RecipeId => id in RECIPES;
/** Parts that go into an engine instead of straight onto the rocket. */
export const INTO_ENGINE: RecipeId[] = ['design', 'injector', 'chamber', 'pump', 'valves', 'gasgen'];
/** What has to be finished before this can be started. */
export const FIRST: Partial<Record<PartId, RecipeId[]>> = { injector: ['design'], chamber: ['design'], pump: ['design'], s2Engine: ['injector', 'chamber', 'pump', 'valves', 'gasgen'] };
/** Parts the crew makes the way you made another one. */
export const COPIES: Partial<Record<PartId, RecipeId>> = { s1Engines: 's2Engine', s2Tank: 's1Tank' };
export const keep = (n: Notes): Notes => Object.fromEntries(PAPER_KEYS.filter((k) => k in n).map((k) => [k, n[k]]));
