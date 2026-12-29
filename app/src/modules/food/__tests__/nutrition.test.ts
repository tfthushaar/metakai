/** Nutrients stored in and read back from a real database. */
import { addDays, dateKey } from '../../../lib/dates';
import { openTestDb, testDb } from '../../../testing/sqliteDb';

jest.mock('../../../core/db/database', () => require('../../../testing/sqliteDb').database);

import { addCustomFood, addLogEntries, copyLog, deleteLogEntry, listCustomFoods, listLog, updateLogEntry, type NewLogEntry } from '../../../core/db/repo';
import { offNutrients } from '../barcode';
import { lowNutrients, topSources, weekFoods, withNutrients } from '../nutrition';
import { nutrientTargets } from '../../../lib/nutrients';

const entry = (patch: Partial<NewLogEntry>): NewLogEntry => ({
  dateKey: '2026-01-05', mealSlot: 'lunch', foodRef: null, name: 'Food', quantity: 1, unit: 'katori', grams: 150, kcal: 100, protein: 5, carbs: 10, fat: 4, fiber: 2, source: 'local', rawInput: null, ...patch,
});

beforeAll(openTestDb);

describe('stored nutrients', () => {
  it('survive a round trip and an edit', () => {
    const [id] = addLogEntries([entry({ nutrients: { iron: 2, vitB12: 0 } })]);
    expect(listLog('2026-01-05')[0].nutrients).toEqual({ iron: 2, vitB12: 0 });
    updateLogEntry(id, { nutrients: { iron: 4 }, quantity: 2 });
    expect(listLog('2026-01-05')[0]).toMatchObject({ nutrients: { iron: 4 }, quantity: 2 });
    updateLogEntry(id, { kcal: 90 });
    expect(listLog('2026-01-05')[0].nutrients).toEqual({ iron: 4 });
    addCustomFood({ name: 'Mine', kcal: 1, protein: 1, carbs: 1, fat: 1, fiber: 1, servingName: null, servingGrams: null, nutrients: { calcium: 9 } });
    expect(listCustomFoods()[0].nutrients).toEqual({ calcium: 9 });
  });

  it('fills in built-in foods logged before nutrients were stored', () => {
    const now = new Date().toISOString();
    for (const [id, ref] of [['old1', 'rajma'], ['old2', null]])
      testDb.runSync("INSERT INTO log_entries (id, date_key, meal_slot, food_ref, name, quantity, unit, grams, kcal, protein, carbs, fat, source, created_at, updated_at) VALUES (?, '2025-12-01', 'lunch', ?, 'Rajma', 1, 'katori', 150, 180, 9, 25, 4.5, 'local', ?, ?)", [id, ref, now, now]);
    const [known, unknown] = withNutrients(listLog('2025-12-01'));
    expect(known.nutrients?.iron).toBeGreaterThan(2);
    expect(unknown.nutrients).toBeNull();
  });
});

describe('copyLog', () => {
  it('copies one meal or the whole day, and can be undone', () => {
    addLogEntries([entry({ dateKey: '2026-02-01', name: 'Dal', nutrients: { iron: 3 } }), entry({ dateKey: '2026-02-01', name: 'Oats', mealSlot: 'breakfast' })]);
    const ids = copyLog('2026-02-01', '2026-02-02', 'lunch');
    expect(listLog('2026-02-02')).toMatchObject([{ name: 'Dal', nutrients: { iron: 3 } }]);
    ids.forEach(deleteLogEntry);
    expect(listLog('2026-02-02')).toEqual([]);
    expect(copyLog('2026-02-01', '2026-02-03')).toHaveLength(2);
    expect(copyLog('2020-01-01', '2026-02-03')).toEqual([]);
  });
});

describe('week', () => {
  it('leaves out today, ranks what is low and names the sources', () => {
    const today = dateKey();
    addLogEntries([
      entry({ dateKey: today, name: 'Today', nutrients: { iron: 100 } }),
      entry({ dateKey: addDays(today, -1), name: 'Rajma', nutrients: { iron: 6, calcium: 900, zinc: 3 } }),
      entry({ dateKey: addDays(today, -2), name: 'Roti', nutrients: { iron: 2, calcium: 900, zinc: 1 } }),
    ]);
    const { foods, days } = weekFoods(today);
    expect(days).toBe(2);
    expect(lowNutrients(foods, days, nutrientTargets({ sex: 'male', age: 30 }, 2000))).toEqual(['zinc', 'iron']);
    expect(topSources(foods, 'iron')).toEqual([{ name: 'Rajma', share: 0.75 }, { name: 'Roti', share: 0.25 }]);
  });
});

it('reads Open Food Facts units', () => {
  const n = offNutrients({ iron_100g: 0.008, sodium_100g: '0.4', 'vitamin-d_100g': 0.0000025, 'vitamin-b12_100g': 0.000001, calcium_100g: 900 })!;
  expect(n.iron).toBeCloseTo(8);
  expect(n.sodium).toBeCloseTo(400);
  expect(n.vitD).toBeCloseTo(100);
  expect(n.vitB12).toBeCloseTo(1);
  expect(n.calcium).toBeUndefined();
  expect(offNutrients({})).toBeNull();
});
