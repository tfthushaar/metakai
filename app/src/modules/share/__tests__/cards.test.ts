/** Share card contents, read from a real database. */
import { openTestDb } from '../../../testing/sqliteDb';

jest.mock('../../../core/db/database', () => require('../../../testing/sqliteDb').database);
jest.mock('../../../core/store/settings', () => ({ useSettings: { getState: () => ({ units: 'metric', gym: { restSeconds: 90 } }) } }));
// The real ones sit beside UI components, which this Node test can't load.
jest.mock('../../workouts/components', () => ({ formatWeight: (kg: number) => String(kg), formatVolume: (kg: number) => String(kg) }));

import { addLogEntries, type NewLogEntry } from '../../../core/db/repo';
import { addRoutineItems, createRoutine, createSplitFromPreset, listSplits, logCompletedWorkout, setRoutineWeekdays, updateRoutineItem, getRoutine } from '../../workouts/repo';
import { SPLIT_PRESETS } from '../../workouts/splits';
import { dietCard, macroShares, routineCard, splitCard, workoutCard } from '../cards';

const food = (patch: Partial<NewLogEntry>): NewLogEntry => ({
  dateKey: '2026-01-05', mealSlot: 'lunch', foodRef: null, name: 'Dal', quantity: 1, unit: 'katori', grams: 150, kcal: 150, protein: 10, carbs: 20, fat: 4, fiber: 5, source: 'local', rawInput: null, ...patch,
});
const bench = 'Barbell_Bench_Press_-_Medium_Grip';

beforeAll(openTestDb);

it('splits calories between macros', () => {
  expect(macroShares({ protein: 9, carbs: 9, fat: 4 })).toEqual([1 / 3, 1 / 3, 1 / 3]);
  expect(macroShares({ protein: 0, carbs: 0, fat: 0 })).toEqual([0, 0, 0]);
});

it('lists a day of food by meal, in order', () => {
  expect(dietCard('2026-01-05')).toBeNull();
  addLogEntries([food({ mealSlot: 'dinner', name: 'Roti', quantity: 2, unit: 'piece', kcal: 200 }), food({}), food({ dateKey: '2026-01-06', name: 'Other day' })]);
  const card = dietCard('2026-01-05')!;
  expect(card.kcal).toBe(350);
  expect(card.sections).toEqual([
    { title: 'Lunch', detail: '150 kcal', rows: [{ label: 'Dal', value: '1 katori' }] },
    { title: 'Dinner', detail: '200 kcal', rows: [{ label: 'Roti', value: '2 pieces' }] },
  ]);
  expect(card.stats[0]).toEqual({ label: 'Protein', value: '20 g' });
});

it('shows best sets and marks records', () => {
  expect(workoutCard('missing', 'metric')).toBeNull();
  const log = (dateKey: string, weightKg: number) =>
    logCompletedWorkout({ name: 'Push', dateKey, durationMin: 45, exercises: [{ exerciseId: bench, sets: [{ weightKg, reps: 8 }, { weightKg: weightKg - 10, reps: 8 }] }, { exerciseId: 'Pushups', sets: [{ weightKg: null, reps: 20 }] }] });
  expect(workoutCard(log('2026-01-05', 60), 'metric')!.sections[0].rows[0].highlight).toBe(false);
  const card = workoutCard(log('2026-01-08', 70), 'metric')!;
  expect(card.sections[0].rows).toMatchObject([
    { value: '2 sets · 70 kg × 8', highlight: true },
    { value: '1 set · 20 reps', highlight: false },
  ]);
  expect(card.stats).toEqual([
    { label: 'Duration', value: '45 min' },
    { label: 'Volume', value: '1040 kg' },
    { label: 'Sets', value: '3' },
    { label: 'Record', value: '1' },
  ]);
});

it('shows a routine and a whole split', () => {
  const id = createRoutine('Push day');
  expect(routineCard(id)).toBeNull();
  addRoutineItems(id, [bench]);
  updateRoutineItem(getRoutine(id)!.items[0].id, { sets: 4, repMin: 5, repMax: 5 });
  setRoutineWeekdays(id, [4, 1]);
  expect(routineCard(id)).toMatchObject({ title: 'Push day', subtitle: 'Mon, Thu', sections: [{ rows: [{ value: '4 × 5' }] }] });

  createSplitFromPreset(SPLIT_PRESETS[0].id);
  const split = splitCard(listSplits()[0].id)!;
  expect(split.sections.map((s) => s.title)).toEqual(SPLIT_PRESETS[0].days.map((d) => d.name));
  expect(split.sections[0].rows.length).toBeGreaterThan(0);
  expect(splitCard('missing')).toBeNull();
});
