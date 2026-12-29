import { listLogBetween, type LogEntry } from '../../core/db/repo';
import { addDays, dateKey } from '../../lib/dates';
import { MICROS, sumNutrients, type Micro, type NutrientKey, type NutrientSource, type NutrientTargets, type NutrientTotals } from '../../lib/nutrients';
import { builtInNutrients } from './foods';

export type LoggedFood = NutrientSource & { name: string; dateKey: string };

/** Logged entries with their nutrients. Built-in foods logged before the app stored these are looked up again. */
export const withNutrients = (entries: LogEntry[]): LoggedFood[] =>
  entries.map((e) => ({ name: e.name, dateKey: e.dateKey, kcal: e.kcal, protein: e.protein, nutrients: e.nutrients ?? builtInNutrients(e.foodRef, e.grams) }));

/** The seven days up to `day`. Today is left out while other days exist, because it is usually only partly logged. */
export function weekFoods(day: string): { foods: LoggedFood[]; days: number } {
  const all = withNutrients(listLogBetween(addDays(day, -6), day));
  const finished = all.filter((f) => f.dateKey !== dateKey());
  const foods = finished.length ? finished : all;
  return { foods, days: new Set(foods.map((f) => f.dateKey)).size };
}

/** Below this share of the target a nutrient counts as low. */
const LOW = 0.7;
/** With less of the food's calories known than this, a low number says little. */
export const ENOUGH_KNOWN = 0.6;

export const isLow = (key: Micro, totals: NutrientTotals, targets: NutrientTargets, days = 1) =>
  (totals.known[key] ?? 0) >= ENOUGH_KNOWN && (totals.amount[key] ?? 0) / Math.max(days, 1) < targets[key] * LOW;

/** Nutrients that ran low over a period, lowest first. */
export function lowNutrients(foods: LoggedFood[], days: number, targets: NutrientTargets): Micro[] {
  const totals = sumNutrients(foods);
  const share = (k: Micro) => (totals.amount[k] ?? 0) / targets[k];
  return MICROS.filter((k) => isLow(k, totals, targets, days)).sort((a, b) => share(a) - share(b));
}

/** The foods that gave most of a nutrient, with their share of it. */
export function topSources(foods: LoggedFood[], key: NutrientKey, limit = 3): { name: string; share: number }[] {
  const by = new Map<string, number>();
  let total = 0;
  for (const f of foods) {
    const v = f.nutrients?.[key] ?? 0;
    total += v;
    if (v > 0) by.set(f.name, (by.get(f.name) ?? 0) + v);
  }
  return [...by].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, v]) => ({ name, share: v / total }));
}
