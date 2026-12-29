# Feature backlog

Ideas from `docs/PLAN.md` with no implementation found in `app/src` on 2026-12-28. Search again before starting one. The order is a suggestion: useful and small first.

## Small

- **Copy yesterday's meals**: log a whole meal or day again. Uses the existing log entries; no schema change.
- **Dietary preferences**: recipe ideas already read `profile.dietary_prefs`, but onboarding always saves it empty. Add a way to set it.
- **CSV export** of weight, food and workouts, next to the backup file.
- **Plateau detection**: say when trend weight has stalled against the phase's planned rate, in the weekly check-in.

## Medium

- **Supersets**: group exercises in a workout, with rest after the group.
- **Swap an exercise mid-workout** for another that trains the same muscle.
- **Import workouts** from Strong or Hevy CSV files.
- **Fasting timer** with a history.
- **Phase recap**: before and after, strength change and stats when a phase ends, as a share card.
- **Calendar view** of food, workouts, weigh-ins and habits.

## Large: agree a scope first

- **Meal plan and grocery list** from foods the user already eats.
- **Training programs** with progression over several weeks (5/3/1 style, GZCLP).
- **Muscle map**: front and back diagram coloured by weekly volume.

## Don't build

Ruled out in `docs/PLAN.md` section 14: social feed, water cuts or PED protocols, medical diagnosis, injury and mobility logs, paid features.
