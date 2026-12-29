import { fromIngredients, sanitize, toItem, type AiItem } from '../aiMeal';
import type { Food } from '../foods';
import { itemNutrients, withPart, withQuantity } from '../parse';

// A real Gemini Flash-Lite answer for "1 katori zunka".
const zunka = {
  name: 'Zunka', quantity: 1, unit: 'katori', grams: 150, kcal: 295, protein: 11.2, carbs: 32, fat: 13.6, fiber: 6,
  ingredients: [{ name: 'besan', grams: 45 }, { name: 'onion', grams: 50 }, { name: 'oil', grams: 10 }, { name: 'coriander leaves', grams: 10 }, { name: 'salt', grams: 2 }, { name: 'spices', grams: 4 }],
};
const item = (patch: object = {}): AiItem => sanitize({ items: [{ ...zunka, ...patch }] }).items[0];

describe('sanitize', () => {
  it('drops what it cannot use', () => {
    expect(sanitize(null)).toEqual({ items: [], meal: null });
    expect(sanitize({ items: 'x', meal: 'brunch' })).toEqual({ items: [], meal: null });
    const { items } = sanitize({ items: [{ name: ' ' }, { name: 'Dal', kcal: -5, ingredients: [{ name: 'dal' }, { grams: 5 }, null] }] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kcal: 0, quantity: 1, unit: 'serving', ingredients: [] });
  });
});

describe('toItem', () => {
  it('works a dish out from its ingredients', () => {
    const it = toItem(item());
    expect(it.food?.id).toBe('ai:zunka');
    expect(it.macros.kcal).toBeGreaterThan(270);
    expect(it.macros.kcal).toBeLessThan(330);
    expect(itemNutrients(it)?.iron).toBeGreaterThan(2);
    expect(it.parts).toHaveLength(6);
  });

  it('recalculates when the oil or the amount changes', () => {
    const full = toItem(item());
    const lessOil = withPart(full, 2, 5);
    expect(full.macros.kcal - lessOil.macros.kcal).toBeCloseTo(44.2, 0);
    expect(lessOil.grams).toBe(full.grams);
    const double = withQuantity(lessOil, 2, 'katori');
    expect(double.macros.kcal).toBeCloseTo(lessOil.macros.kcal * 2);
    expect(double.parts?.[2].grams).toBe(10);
  });

  it('keeps a named sabzi instead of swapping in a similar one', () => {
    expect(toItem(item({ name: 'Sem aloo sabzi' })).food?.id).toBe('ai:sem aloo sabzi');
    expect(toItem(item({ name: 'Lauki sabzi, less oil' })).food?.id).toBe('ai:lauki sabzi, less oil');
    expect(toItem(item({ name: 'Lauki sabzi (bottle gourd)' })).food?.id).toBe('lauki_sabzi');
  });

  it('uses the user’s own food for calories and adds nutrients to it', () => {
    const mine: Food = { id: 'custom:1', name: 'Zunka', aliases: [], per100: { kcal: 100, protein: 5, carbs: 10, fat: 4, fiber: 2 }, units: {}, defaultUnit: 'g' };
    const it = toItem(item(), [mine]);
    expect(it.food?.id).toBe('custom:1');
    expect(it.macros.kcal).toBeCloseTo(150);
    expect(itemNutrients(it)?.iron).toBeGreaterThan(2);
  });

  it('falls back to the AI’s totals when the ingredients can’t be right', () => {
    const pot = item({ ingredients: [{ name: 'besan', grams: 500 }, { name: 'oil', grams: 100 }] });
    expect(fromIngredients(pot, 150)).toBeNull();
    const it = toItem(pot);
    expect(it.macros.kcal).toBeCloseTo(295);
    expect(it.food?.nutrients).toBeNull();
    expect(it.parts).toBeUndefined();
    expect(fromIngredients(item({ ingredients: [] }), 150)).toBeNull();
    expect(fromIngredients(item({ ingredients: [{ name: 'mystery', grams: 100 }] }), 150)).toBeNull();
    // Calories without the fat behind them.
    expect(fromIngredients(item({ ingredients: [{ name: 'sev', grams: 50, kcal: 280, protein: 5, carbs: 20 }] }), 150)).toBeNull();
  });

  it('takes an ingredient it doesn’t know from the AI, and leaves nutrients unknown', () => {
    const it = toItem(item({ name: 'Ker sangri', kcal: 230, ingredients: [{ name: 'ker sangri', grams: 50, kcal: 140, protein: 6, carbs: 26, fat: 1.3, fiber: 8 }, { name: 'oil', grams: 10 }] }));
    expect(it.macros.kcal).toBeCloseTo(228.4);
    expect(itemNutrients(it)?.iron).toBeUndefined();
  });

  it('corrects calories its own macros contradict', () => {
    expect(toItem(item({ kcal: 100, ingredients: [] })).macros.kcal).toBeCloseTo(295.2, 0);
  });
});
