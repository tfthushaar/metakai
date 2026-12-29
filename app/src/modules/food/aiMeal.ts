import { scaleNutrients } from '../../lib/nutrients';
import type { Food, Macros } from './foods';
import { compose, findIngredient, INGREDIENTS, type Part } from './ingredients';
import { matchFood, resolveItem, withQuantity, type MealHint, type ParsedItem } from './parse';

/**
 * What the AI is asked, and how its answer becomes food items. The AI names each dish's raw ingredients and weights;
 * the numbers come from the app's ingredient table, because models know recipes better than nutrient tables.
 */

export interface AiIngredient {
  name: string;
  grams: number;
  /** For its grams, only when it isn't in the ingredient table. */
  estimate: Macros | null;
}

export interface AiItem extends Macros {
  name: string;
  quantity: number;
  unit: string;
  grams: number;
  ingredients: AiIngredient[];
}

export const SYSTEM = `You are an expert in Indian home cooking and nutrition. You turn meal descriptions into food items with the raw ingredients of the portion eaten.

Items:
- One item per distinct food or dish. Split "2 rotis with ghee" into roti and ghee. Keep a dish such as aloo gobi or rajma chawal as one item.
- name: the usual dish name in English letters, with regional names recognised (turai = ridge gourd, arbi = taro, poriyal/thoran = South Indian dry sabzi with coconut, saag = cooked greens). If the user says how it was made (less oil, extra ghee, restaurant, fried), keep that in the name, such as "Lauki sabzi, less oil".
- quantity and unit as the user said them (g, ml, piece, cup, katori, bowl, plate, tbsp, tsp, scoop, slice, glass). With no amount given, use one normal serving.
- grams: weight of the portion as eaten, cooked (ml for drinks). Katori about 150 g, bowl 250 g, plate 300 g, roti 40 g, paratha 80 g.
- Assume cooked weight for meat, rice and dal unless the user says raw.
- kcal, protein, carbs, fat, fiber: your totals for the portion, used as a cross-check.
- Never invent foods the user did not mention.

ingredients: what went into this portion only, not the whole pot, as RAW, edible, uncooked grams.
- Always include the cooking oil or ghee, salt (about 1 g per katori) and any sugar. Home sabzi: about 6 to 8 g oil per 150 g katori. Restaurant gravies: about 12 to 20 g fat, often with cream, butter or cashews. Follow the user if they say less or more oil.
- Dry weights for rice, dal, pulses, flour and soya chunks: 150 g cooked rice is about 55 g raw rice; a 150 g katori of dal about 35 g raw dal; a 40 g roti about 28 g atta.
- Vegetables lose water: 150 g of cooked bhindi or beans is about 165 g raw, and leafy greens shrink to about half.
- Leave out water. Put all dry spices together as "spices".
- Use these names whenever one fits: ${INGREDIENTS.map((i) => i.names[0]).join(', ')}.
- For an ingredient that isn't on the list, use its plain English name and also give its kcal, protein, carbs, fat and fiber for its grams.
- For a branded or packaged food whose recipe you don't know, return an empty list.

meal: breakfast, lunch, dinner, snacks, or null if not stated.`;

const NUM = { type: 'number' };
const MACROS = { kcal: NUM, protein: NUM, carbs: NUM, fat: NUM, fiber: NUM };
export const SCHEMA = {
  type: 'object',
  properties: {
    meal: { type: 'string', nullable: true, enum: ['breakfast', 'lunch', 'dinner', 'snacks'] },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          quantity: NUM,
          unit: { type: 'string' },
          grams: NUM,
          ingredients: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, grams: NUM, ...MACROS }, required: ['name', 'grams'] } },
          ...MACROS,
        },
        required: ['name', 'quantity', 'unit', 'grams', 'ingredients', 'kcal', 'protein', 'carbs', 'fat', 'fiber'],
      },
    },
  },
  required: ['items'],
};

export const SHAPE_HINT =
  '{"meal": "breakfast"|"lunch"|"dinner"|"snacks"|null, "items": [{"name","quantity","unit","grams","ingredients":[{"name","grams"}],"kcal","protein","carbs","fat","fiber"}]}. Add kcal, protein, carbs, fat and fiber to an ingredient only when it is not on the list.';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const macros = (r: Record<string, unknown>): Macros => ({ kcal: num(r.kcal), protein: num(r.protein), carbs: num(r.carbs), fat: num(r.fat), fiber: num(r.fiber) });

export function sanitize(raw: unknown): { items: AiItem[]; meal: MealHint } {
  const r = (raw ?? {}) as { meal?: unknown; items?: unknown };
  const list = (Array.isArray(r.items) ? r.items : []) as Record<string, unknown>[];
  const items = list
    .filter((i) => typeof i?.name === 'string' && i.name.trim())
    .slice(0, 30)
    .map((i) => ({
      name: String(i.name).trim(),
      quantity: num(i.quantity) || 1,
      unit: typeof i.unit === 'string' && i.unit ? i.unit : 'serving',
      grams: num(i.grams),
      ...macros(i),
      ingredients: ((Array.isArray(i.ingredients) ? i.ingredients : []) as Record<string, unknown>[])
        .filter((p) => typeof p?.name === 'string' && p.name.trim() && num(p.grams) > 0)
        .slice(0, 25)
        .map((p) => ({ name: String(p.name).trim(), grams: num(p.grams), estimate: num(p.kcal) > 0 ? macros(p) : null })),
    }));
  const meal = (['breakfast', 'lunch', 'dinner', 'snacks'].includes(String(r.meal)) ? r.meal : null) as MealHint;
  return { items, meal };
}

const scale = (m: Macros, k: number): Macros => ({ kcal: m.kcal * k, protein: m.protein * k, carbs: m.carbs * k, fat: m.fat * k, fiber: m.fiber * k });

/** An unlisted ingredient sometimes comes with calories but not the fat behind them. */
const addsUp = (m: Macros | null) => m != null && m.protein * 4 + m.carbs * 4 + m.fat * 9 > m.kcal * 0.7;

/** The dish added up from its ingredients, or null when they can't be right and the AI's own totals are the better guess. */
export function fromIngredients(ai: AiItem, grams: number): { parts: Part[]; composed: ReturnType<typeof compose> } | null {
  if (ai.ingredients.length === 0 || ai.ingredients.some((p) => !findIngredient(p.name) && !addsUp(p.estimate))) return null;
  const parts = ai.ingredients.map((p): Part => ({ name: findIngredient(p.name)?.names[0] ?? p.name, grams: p.grams, ...(p.estimate && !findIngredient(p.name) && { estimate: scale(p.estimate, 100 / p.grams) }) }));
  const composed = compose(parts);
  const raw = parts.reduce((s, p) => s + p.grams, 0);
  const { kcal } = composed.macros;
  // Greens can weigh over twice as much raw; more than that, or denser than pure fat, means the weights are for a whole pot.
  if (raw > grams * 3 || kcal > grams * 9) return null;
  if (ai.kcal > 0 && (kcal > ai.kcal * 2 || kcal < ai.kcal / 2) && Math.abs(kcal - ai.kcal) > 40) return null;
  return { parts, composed };
}

/** The AI's own totals, with calories corrected when its macros can't add up to them. */
function ownTotals(ai: AiItem, grams: number): Macros {
  const fromMacros = ai.protein * 4 + ai.carbs * 4 + ai.fat * 9;
  const kcal = ai.kcal === 0 || fromMacros > ai.kcal * 1.35 || ai.kcal > grams * 9 ? fromMacros : ai.kcal;
  return { kcal, protein: ai.protein, carbs: ai.carbs, fat: ai.fat, fiber: ai.fiber };
}

/** The user's foods and the built-in ones win when they are clearly the same food; otherwise the dish is built from its ingredients. */
export function toItem(ai: AiItem, extraFoods: Food[] = []): ParsedItem {
  const grams = ai.grams > 0 ? ai.grams : 100;
  const made = fromIngredients(ai, grams);
  const nutrients = made?.composed.nutrients ? scaleNutrients(made.composed.nutrients, 100 / grams) : null;

  const match = matchFood(ai.name.replace(/\(.*?\)/g, ' '), extraFoods);
  if (match && match.score >= 0.7 && !match.partial && ai.grams > 0) {
    const known = match.food.nutrients ? match.food : { ...match.food, nutrients };
    const byGrams = resolveItem(ai.name, known, ai.grams, 'g', match.score);
    const unitGrams = known.units[ai.unit];
    if (unitGrams && Math.abs(unitGrams * ai.quantity - ai.grams) / ai.grams < 0.35) return withQuantity(byGrams, ai.quantity, ai.unit);
    return byGrams;
  }

  const food: Food = {
    id: `ai:${ai.name.toLowerCase()}`,
    name: ai.name.charAt(0).toUpperCase() + ai.name.slice(1),
    aliases: [],
    per100: scale(made?.composed.macros ?? ownTotals(ai, grams), 100 / grams),
    units: { [ai.unit]: grams / Math.max(ai.quantity, 0.01) },
    defaultUnit: ai.unit,
    nutrients,
  };
  return { ...resolveItem(ai.name, food, ai.quantity, ai.unit, 0.6), confidence: 'low', ...(made && { parts: made.parts }) };
}
