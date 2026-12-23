import type { PartId } from '../catalog';
import { chamber } from './chamber';
import { design, PAPER_KEYS } from './design';
import { downcomer } from './downcomer';
import { engine } from './engine';
import { injector } from './injector';
import type { Notes, Recipe, RecipeId } from './process';

export const RECIPES: Record<RecipeId, Recipe> = { downcomer, design, injector, chamber, s2Engine: engine };
export const isRecipe = (id: string): id is RecipeId => id in RECIPES;
/** Parts that go into an engine instead of straight onto the rocket. */
export const INTO_ENGINE: RecipeId[] = ['design', 'injector', 'chamber'];
/** What has to be finished before this can be started. */
export const FIRST: Partial<Record<PartId, RecipeId[]>> = { injector: ['design'], chamber: ['design'], s2Engine: ['injector', 'chamber'] };
export const keep = (n: Notes): Notes => Object.fromEntries(PAPER_KEYS.filter((k) => k in n).map((k) => [k, n[k]]));
