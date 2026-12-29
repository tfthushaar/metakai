/** Append-only. Each entry runs once, in order, tracked by PRAGMA user_version. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE profile (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT,
    sex TEXT NOT NULL,
    birth_date TEXT NOT NULL,
    height_cm REAL NOT NULL,
    activity TEXT NOT NULL,
    experience TEXT NOT NULL,
    body_fat_pct REAL,
    dietary_prefs TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE phases (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    goal_type TEXT NOT NULL,
    status TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    start_kg REAL NOT NULL,
    target_kg REAL,
    rate_pct_week REAL NOT NULL,
    overrides TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE weight_entries (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    measured_at TEXT NOT NULL,
    kg REAL NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX weight_entries_date ON weight_entries (date_key);

  CREATE TABLE log_entries (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    meal_slot TEXT NOT NULL,
    food_ref TEXT,
    name TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL,
    grams REAL,
    kcal REAL NOT NULL,
    protein REAL NOT NULL,
    carbs REAL NOT NULL,
    fat REAL NOT NULL,
    fiber REAL NOT NULL DEFAULT 0,
    source TEXT NOT NULL,
    raw_input TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX log_entries_date ON log_entries (date_key);

  CREATE TABLE custom_foods (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    kcal REAL NOT NULL,
    protein REAL NOT NULL,
    carbs REAL NOT NULL,
    fat REAL NOT NULL,
    fiber REAL NOT NULL DEFAULT 0,
    serving_name TEXT,
    serving_grams REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE water_entries (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    ml REAL NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX water_entries_date ON water_entries (date_key);

  CREATE TABLE sync_state (
    table_name TEXT PRIMARY KEY NOT NULL,
    last_pulled_at TEXT
  );
  `,
  `
  CREATE TABLE custom_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    primary_muscles TEXT NOT NULL DEFAULT '[]',
    secondary_muscles TEXT NOT NULL DEFAULT '[]',
    equipment TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE routines (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    notes TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE routine_items (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    routine_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    sets INTEGER NOT NULL DEFAULT 3,
    rep_min INTEGER NOT NULL DEFAULT 8,
    rep_max INTEGER NOT NULL DEFAULT 12,
    rest_s INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX routine_items_routine ON routine_items (routine_id);

  CREATE TABLE workouts (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    routine_id TEXT,
    date_key TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    notes TEXT,
    rating INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX workouts_started ON workouts (started_at);

  CREATE TABLE workout_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    workout_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    rest_s INTEGER,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX workout_exercises_workout ON workout_exercises (workout_id);
  CREATE INDEX workout_exercises_exercise ON workout_exercises (exercise_id);

  CREATE TABLE workout_sets (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    workout_id TEXT NOT NULL,
    workout_exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'working',
    weight_kg REAL,
    reps INTEGER,
    rpe REAL,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX workout_sets_we ON workout_sets (workout_exercise_id);
  CREATE INDEX workout_sets_workout ON workout_sets (workout_id);
  `,
  `
  CREATE TABLE measurements (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    site TEXT NOT NULL,
    cm REAL NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX measurements_site_date ON measurements (site, date_key);

  CREATE TABLE body_comp_entries (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    method TEXT NOT NULL,
    bf_pct REAL NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE progress_photos (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    pose TEXT NOT NULL,
    local_path TEXT,
    storage_path TEXT,
    weight_kg REAL,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX progress_photos_date ON progress_photos (date_key);

  CREATE TABLE habits (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'manual',
    position INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );

  CREATE TABLE habit_logs (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    habit_id TEXT NOT NULL,
    date_key TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX habit_logs_date ON habit_logs (date_key);

  CREATE TABLE saved_meals (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    items TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  `,
  `
  ALTER TABLE workout_exercises ADD COLUMN rep_min INTEGER;
  ALTER TABLE workout_exercises ADD COLUMN rep_max INTEGER;
  ALTER TABLE routines ADD COLUMN weekdays TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE custom_foods ADD COLUMN barcode TEXT;
  CREATE INDEX custom_foods_barcode ON custom_foods (barcode);
  `,
  `
  CREATE TABLE splits (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    preset TEXT,
    active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  ALTER TABLE routines ADD COLUMN split_id TEXT;
  ALTER TABLE routines ADD COLUMN muscle_groups TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE workouts ADD COLUMN kcal REAL;
  `,
  `
  CREATE TABLE cardio_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    duration_min REAL NOT NULL,
    distance_km REAL,
    avg_hr REAL,
    rpe INTEGER,
    kcal REAL,
    intervals TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX cardio_sessions_date_key ON cardio_sessions (date_key);
  CREATE TABLE recovery_checkins (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    sleep_hours REAL,
    sleep_quality INTEGER,
    soreness INTEGER,
    stress INTEGER,
    energy INTEGER,
    mood INTEGER,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX recovery_checkins_date_key ON recovery_checkins (date_key);
  CREATE TABLE health_markers (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    label TEXT,
    value REAL NOT NULL,
    value2 REAL,
    unit TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX health_markers_kind ON health_markers (kind, date_key);
  CREATE TABLE supplements (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    name TEXT NOT NULL,
    dose TEXT,
    timing TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE TABLE supplement_logs (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    supplement_id TEXT NOT NULL,
    date_key TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX supplement_logs_date_key ON supplement_logs (date_key);
  `,
  `
  ALTER TABLE cardio_sessions ADD COLUMN route TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN elevation_m REAL;
  ALTER TABLE cardio_sessions ADD COLUMN elapsed_min REAL;
  ALTER TABLE cardio_sessions ADD COLUMN splits TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN title TEXT;
  -- Live GPS fixes for the recording in progress. Local only, cleared after saving.
  CREATE TABLE gps_live (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    segment INTEGER NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    alt REAL,
    acc REAL,
    t INTEGER NOT NULL
  );
  `,
  `
  CREATE TABLE achievements (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    earned_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  `,
  `
  -- Watches and health apps: where a row came from, its id there, heart rate and share state.
  ALTER TABLE weight_entries ADD COLUMN external_id TEXT;
  ALTER TABLE weight_entries ADD COLUMN shared_at TEXT;
  ALTER TABLE body_comp_entries ADD COLUMN external_id TEXT;
  ALTER TABLE health_markers ADD COLUMN source TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN source TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN external_id TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN max_hr REAL;
  ALTER TABLE cardio_sessions ADD COLUMN shared_at TEXT;
  ALTER TABLE workouts ADD COLUMN avg_hr REAL;
  ALTER TABLE workouts ADD COLUMN max_hr REAL;
  ALTER TABLE workouts ADD COLUMN shared_at TEXT;
  CREATE INDEX weight_entries_external ON weight_entries (external_id);
  CREATE INDEX cardio_sessions_external ON cardio_sessions (external_id);
  `,
  `
  -- Watch sleep with its stages, which app each watch reading came from, and watch sessions
  -- matched to workouts logged here.
  CREATE TABLE sleep_nights (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    date_key TEXT NOT NULL,
    asleep_min REAL NOT NULL,
    deep_min REAL,
    rem_min REAL,
    light_min REAL,
    awake_min REAL,
    bed_start TEXT,
    bed_end TEXT,
    origin TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    synced_at TEXT
  );
  CREATE INDEX sleep_nights_date_key ON sleep_nights (date_key);
  ALTER TABLE health_markers ADD COLUMN origin TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN origin TEXT;
  ALTER TABLE cardio_sessions ADD COLUMN started_at TEXT;
  ALTER TABLE workouts ADD COLUMN external_id TEXT;
  CREATE INDEX workouts_external ON workouts (external_id);
  `,
  `
  -- Vitamins, minerals and amino acids as JSON: for the amount logged, and per 100 g for saved foods.
  -- NULL means unknown, and so does any nutrient missing from the JSON.
  ALTER TABLE log_entries ADD COLUMN nutrients TEXT;
  ALTER TABLE custom_foods ADD COLUMN nutrients TEXT;
  `,
];
