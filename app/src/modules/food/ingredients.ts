import data from './data/ingredients.json';
import { NUTRIENT_KEYS, type Nutrients } from '../../lib/nutrients';
import type { Macros } from './foods';

/** Raw ingredients, per 100 g. Built from USDA data by scripts/build-nutrients.mjs. */
export interface Ingredient {
  id: string;
  /** The first name is shown; the rest are for matching. */
  names: string[];
  per100: Macros;
  nutrients: Nutrients;
}

const MACROS = ['kcal', 'protein', 'carbs', 'fat', 'fiber'] as const;

export const INGREDIENTS: Ingredient[] = (data.rows as (string | number | null)[][]).map(([id, names, ...values]) => {
  const v = Object.fromEntries(data.keys.map((k, i) => [k, values[i]])) as Record<string, number | null>;
  return {
    id: id as string,
    names: (names as string).split(', '),
    per100: Object.fromEntries(MACROS.map((k) => [k, v[k] ?? 0])) as unknown as Macros,
    nutrients: Object.fromEntries(NUTRIENT_KEYS.filter((k) => v[k] != null).map((k) => [k, v[k]])) as Nutrients,
  };
});

const BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]));
const plain = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z\s]/g, ' ').replace(/\b(raw|fresh|chopped|dried|dry|whole|cooked|boiled|leaf|leaves|powder)\b/g, ' ').replace(/\s+/g, ' ').trim();
const singular = (s: string) => s.replace(/oes\b/g, 'o').replace(/([^s])s\b/g, '$1');
const BY_NAME = new Map(INGREDIENTS.flatMap((i) => i.names.map((n) => [singular(plain(n)), i] as const)));
// "Fenugreek leaves" and "coriander powder" only mean the right thing with their last word.
const EXACT = new Map(INGREDIENTS.flatMap((i) => i.names.map((n) => [n, i] as const)));

export function findIngredient(name: string): Ingredient | null {
  return EXACT.get(name.trim().toLowerCase()) ?? BY_NAME.get(singular(plain(name))) ?? null;
}

export interface Part {
  name: string;
  /** Raw, edible grams. */
  grams: number;
  /** Per 100 g, for something the ingredient table doesn't have. */
  estimate?: Macros;
}

export interface Composed {
  macros: Macros;
  nutrients: Nutrients | null;
}

/** Cooking destroys some of these two. About what USDA's retention tables give for vegetables and pulses. */
const KEPT_AFTER_COOKING: Partial<Record<keyof Nutrients, number>> = { vitC: 0.75, folate: 0.75 };
const AMINO = ['lys', 'saa', 'thr', 'trp'];

/** Adds up a dish from its raw ingredients. */
export function compose(parts: Part[], cooked = true): Composed {
  const macros: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  const found = parts.map((p) => {
    const ing = findIngredient(p.name);
    const per100 = ing?.per100 ?? p.estimate;
    const k = p.grams / 100;
    if (per100) for (const m of MACROS) macros[m] += per100[m] * k;
    return { ing, k, kcal: (per100?.kcal ?? 0) * k, protein: (per100?.protein ?? 0) * k };
  });

  const nutrients: Nutrients = {};
  for (const key of NUTRIENT_KEYS) {
    // A nutrient counts as known when the ingredients missing it are a small part of the dish.
    const by = AMINO.includes(key) ? 'protein' : 'kcal';
    const total = macros[by];
    const have = found.filter((f) => f.ing?.nutrients[key] != null);
    const share = total > 0 ? have.reduce((s, f) => s + f[by], 0) / total : 1;
    if (have.length === 0 || share < 0.85) continue;
    const sum = have.reduce((s, f) => s + f.ing!.nutrients[key]! * f.k, 0);
    nutrients[key] = sum * (cooked ? (KEPT_AFTER_COOKING[key] ?? 1) : 1);
  }
  return { macros, nutrients: Object.keys(nutrients).length ? nutrients : null };
}

/** Reads "paneer 35, onion 20". Grams of raw ingredient in 100 g of the finished food. */
export function recipe(text: string): Part[] {
  return text.split(', ').map((s) => {
    const at = s.lastIndexOf(' ');
    const ingredient = BY_ID.get(s.slice(0, at));
    if (!ingredient) throw new Error(`Unknown ingredient: ${s}`);
    return { name: ingredient.names[0], grams: Number(s.slice(at + 1)) };
  });
}
