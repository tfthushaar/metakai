import { weeklyCheckin, type Checkin } from '../../lib/checkin';
import { addDays, dateKey } from '../../lib/dates';
import { getDb } from '../db/database';
import { dailyTotals } from '../db/repo';
import { readBody, type BodyState } from './useBody';

export function workoutsBetween(from: string, to: string): number {
  return (
    getDb().getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM workouts WHERE deleted_at IS NULL AND ended_at IS NOT NULL AND date_key >= ? AND date_key <= ?', [from, to])?.n ?? 0
  );
}

export function plannedWorkouts(): number {
  const rows = getDb().getAllSync<{ weekdays: string }>("SELECT weekdays FROM routines WHERE deleted_at IS NULL AND weekdays != '[]'");
  const days = new Set<number>();
  rows.forEach((r) => (JSON.parse(r.weekdays) as number[]).forEach((d) => days.add(d)));
  return days.size;
}

/** The week ending `weekEnd`, checked against today's targets. Null without a goal. */
export function checkinFor(body: BodyState, totals: ReturnType<typeof dailyTotals>, weekEnd: string, workouts: number, planned: number): Checkin | null {
  const { phase, targets, currentKg, plannedWeeklyKg, trend } = body;
  if (!phase || !targets || currentKg == null || plannedWeeklyKg == null) return null;
  return weeklyCheckin({
    weekEnd,
    intake: totals.map((d) => ({ date: d.dateKey, kcal: d.kcal })),
    trend,
    targetKcal: targets.kcal,
    targetProtein: targets.protein,
    proteinByDay: totals.map((d) => ({ date: d.dateKey, protein: d.protein })),
    plannedWeeklyKg,
    workouts,
    plannedWorkouts: planned,
  });
}

/**
 * Targets, trend and this week's check-in, written into backups for other tools (the Life Dashboard)
 * that read the file but can't run Metakai's goal logic. Restore ignores it.
 */
export function bodySummary() {
  const today = dateKey();
  const body = readBody();
  const t = body.targets;
  return {
    date: today,
    goal: body.phase?.goalType ?? null,
    currentKg: body.currentKg,
    weeklyChangeKg: body.weeklyChange,
    plannedWeeklyKg: body.plannedWeeklyKg,
    etaDate: body.etaDate,
    targets: t && { kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat, fiber: t.fiber },
    checkin: checkinFor(body, dailyTotals(addDays(today, -35)), today, workoutsBetween(addDays(today, -6), today), plannedWorkouts()),
  };
}
