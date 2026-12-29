import { listLog, MEAL_SLOTS } from '../../core/db/repo';
import { formatLong } from '../../lib/dates';
import { bestSet, formatDurationWords, setVolume } from '../../lib/strength';
import { weightUnit, type UnitSystem } from '../../lib/units';
import { formatAmount, sumMacros } from '../food/parse';
import type { CardSection, ShareStat } from '../ranks/ShareCard';
import { formatVolume, formatWeight } from '../workouts/components';
import { MUSCLE_LABEL } from '../workouts/exercises';
import { getExercise, getRoutine, getWorkout, listSplits, workoutPrs, type Routine } from '../workouts/repo';

export interface CardContent {
  eyebrow: string;
  title: string;
  subtitle?: string;
  stats: ShareStat[];
  sections: CardSection[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayNames = (weekdays: number[]) => [...weekdays].sort().map((d) => DAY_NAMES[d]).join(', ');

/** Share of calories from each macro, 0–1. All zero when no macros were logged. */
export function macroShares(m: { protein: number; carbs: number; fat: number }): [number, number, number] {
  const kcal = [m.protein * 4, m.carbs * 4, m.fat * 9];
  const total = kcal[0] + kcal[1] + kcal[2];
  return total > 0 ? [kcal[0] / total, kcal[1] / total, kcal[2] / total] : [0, 0, 0];
}

/** Everything eaten on a day. Leaves out targets and body weight, which are nobody else's business. */
export function dietCard(day: string): (CardContent & { kcal: number; shares: [number, number, number] }) | null {
  const log = listLog(day);
  if (log.length === 0) return null;
  const total = sumMacros(log);
  const grams = (n: number) => `${Math.round(n)} g`;
  return {
    eyebrow: formatLong(day),
    title: 'What I ate',
    kcal: Math.round(total.kcal),
    shares: macroShares(total),
    stats: [
      { label: 'Protein', value: grams(total.protein) },
      { label: 'Carbs', value: grams(total.carbs) },
      { label: 'Fat', value: grams(total.fat) },
      { label: 'Fiber', value: grams(total.fiber) },
    ],
    sections: MEAL_SLOTS.map((slot) => ({ slot, entries: log.filter((e) => e.mealSlot === slot.id) }))
      .filter(({ entries }) => entries.length > 0)
      .map(({ slot, entries }) => ({
        title: slot.title,
        detail: `${Math.round(sumMacros(entries).kcal)} kcal`,
        rows: entries.map((e) => ({ label: e.name, value: formatAmount(e.quantity, e.unit) })),
      })),
  };
}

export function workoutCard(id: string, units: UnitSystem): CardContent | null {
  const workout = getWorkout(id);
  if (!workout || workout.exercises.length === 0) return null;
  const records = new Set(workoutPrs(workout).map((p) => p.exerciseId));
  const exercises = workout.exercises.map((e) => {
    const sets = e.sets.filter((s) => s.kind !== 'warmup');
    const weighted = sets.filter((s) => s.weightKg != null && s.reps != null).map((s) => ({ weight: s.weightKg!, reps: s.reps! }));
    return { id: e.exerciseId, sets, weighted };
  });
  const weighted = exercises.flatMap((e) => e.weighted);
  const volume = setVolume(weighted);
  const muscles = [...new Set(exercises.flatMap((e) => getExercise(e.id).primary))];
  const ms = workout.endedAt ? new Date(workout.endedAt).getTime() - new Date(workout.startedAt).getTime() : 0;

  return {
    eyebrow: formatLong(workout.dateKey),
    title: workout.name,
    subtitle: muscles.map(MUSCLE_LABEL).join(' · ') || undefined,
    stats: [
      ...(ms >= 60_000 ? [{ label: 'Duration', value: formatDurationWords(ms) }] : []),
      ...(volume > 0 ? [{ label: 'Volume', value: `${formatVolume(volume, units)} ${weightUnit(units)}` }] : []),
      { label: 'Sets', value: String(exercises.reduce((n, e) => n + e.sets.length, 0)) },
      ...(records.size > 0 ? [{ label: records.size === 1 ? 'Record' : 'Records', value: String(records.size) }] : []),
    ],
    sections: [
      {
        rows: exercises.map((e) => {
          const best = bestSet(e.weighted);
          const reps = Math.max(0, ...e.sets.map((s) => s.reps ?? 0));
          const top = best && best.weight > 0 ? `${formatWeight(best.weight, units)} ${weightUnit(units)} × ${best.reps}` : reps > 0 ? plural(reps, 'rep') : null;
          return { label: getExercise(e.id).name, value: [plural(e.sets.length, 'set'), top].filter(Boolean).join(' · '), highlight: records.has(e.id) };
        }),
      },
    ],
  };
}

const planRows = (r: Routine) =>
  r.items.map((i) => ({ label: getExercise(i.exerciseId).name, value: `${i.sets} × ${i.repMin === i.repMax ? i.repMin : `${i.repMin}–${i.repMax}`}` }));
const planStats = (days: Routine[]): ShareStat[] => {
  const items = days.flatMap((d) => d.items);
  const perWeek = new Set(days.flatMap((d) => d.weekdays)).size;
  return [
    ...(days.length > 1 ? [{ label: 'Workouts', value: String(days.length) }] : []),
    { label: 'Exercises', value: String(new Set(items.map((i) => i.exerciseId)).size) },
    { label: 'Sets', value: String(items.reduce((n, i) => n + i.sets, 0)) },
    ...(perWeek > 0 ? [{ label: 'Days a week', value: String(perWeek) }] : []),
  ];
};

export function routineCard(id: string): CardContent | null {
  const routine = getRoutine(id);
  if (!routine || routine.items.length === 0) return null;
  return {
    eyebrow: 'Workout routine',
    title: routine.name,
    subtitle: dayNames(routine.weekdays) || undefined,
    stats: planStats([routine]),
    sections: [{ rows: planRows(routine) }],
  };
}

/** A whole training week, one section per day. */
export function splitCard(id: string): CardContent | null {
  const split = listSplits().find((s) => s.id === id);
  const days = split?.days.filter((d) => d.items.length > 0) ?? [];
  if (!split || days.length === 0) return null;
  return {
    eyebrow: 'Training split',
    title: split.name,
    stats: planStats(days),
    sections: days.map((d) => ({ title: d.name, detail: dayNames(d.weekdays), rows: planRows(d) })),
  };
}
