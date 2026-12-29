/** Two devices with their own databases and settings, sharing one pretend Google Drive. */
jest.mock('../db/engine', () => {
  const { testDb } = require('../../testing/sqliteDb');
  return { openDb: () => testDb };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {}, Directory: class { exists = true; } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('../store/kv', () => {
  const kv = new Map<string, string>();
  return { __esModule: true, default: { getItemSync: (k: string) => kv.get(k) ?? null, setItemSync: (k: string, v: string) => void kv.set(k, v), removeItemSync: (k: string) => void kv.delete(k) } };
});
jest.mock('../google', () => ({ configureGoogle: () => {}, googleTokens: async () => ({ accessToken: 't', idToken: null }), googleError: (e: Error) => e.message, signOutGoogle: async () => {} }));

let remote: { id: string; name: string; modifiedTime: string; body: string } | null = null;
let uploads = 0;
const reply = (body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body));

beforeEach(() => {
  remote = null;
  uploads = 0;
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    if (url.includes('/upload/')) {
      const body = String(init.body);
      const modifiedTime = `v${++uploads}`;
      remote = { id: 'f', name: 'metakai-data.json', modifiedTime, body: init.method === 'POST' ? body.split('\r\n\r\n')[2].split('\r\n--')[0] : body };
      return reply({ modifiedTime });
    }
    if (url.includes('alt=media')) return reply(remote!.body);
    return reply({ files: remote ? [{ id: remote.id, name: remote.name, modifiedTime: remote.modifiedTime }] : [] });
  }) as never;
});

async function device() {
  let d!: {
    sqlite: typeof import('../../testing/sqliteDb');
    drive: typeof import('../drive');
    repo: typeof import('../db/repo');
    habits: typeof import('../../modules/habits/repo');
    settings: typeof import('../store/settings');
  };
  jest.isolateModules(() => {
    d = {
      sqlite: require('../../testing/sqliteDb'),
      drive: require('../drive'),
      repo: require('../db/repo'),
      habits: require('../../modules/habits/repo'),
      settings: require('../store/settings'),
    };
  });
  await d.sqlite.openTestDb();
  d.sqlite.testDb.execSync(`PRAGMA user_version = ${require('../db/migrations').MIGRATIONS.length}`);
  const set = d.settings.useSettings.getState().set;
  let stop = () => {};
  return {
    ...d,
    set,
    settingsNow: () => d.settings.useSettings.getState(),
    signIn: () => {
      set({ drive: { ...d.settings.DEFAULT_DRIVE, enabled: true, email: 'me' } });
      stop = d.drive.watchForChanges();
    },
    stop: () => stop(),
    setUp: (heightCm: number) => {
      d.repo.saveProfile({ name: null, sex: 'male', birthDate: '1996-04-02', heightCm, activity: 'moderate', experience: 'beginner', bodyFatPct: null, dietaryPrefs: [] });
      d.repo.startPhase({ goalType: 'cut', startDate: '2026-01-01', startKg: 80, targetKg: 72, ratePctWeek: 0.5, overrides: {} });
      d.habits.seedHabits(true);
    },
    eat: (name: string) =>
      d.repo.addLogEntries([
        { dateKey: '2026-01-05', mealSlot: 'lunch', foodRef: null, name, quantity: 1, unit: 'katori', grams: 150, kcal: 100, protein: 5, carbs: 10, fat: 4, fiber: 2, source: 'local', rawInput: null },
      ])[0],
    foods: () => d.repo.listLog('2026-01-05').map((e) => e.name).sort(),
  };
}
type Device = Awaited<ReturnType<typeof device>>;

let phone: Device;
let laptop: Device;
const tick = () => new Promise((r) => setTimeout(r, 3));
const sync = async (...devices: Device[]) => {
  for (const d of devices) {
    await tick();
    await d.drive.syncDrive();
    expect(d.drive.useDrive.getState().error).toBeNull();
  }
};

beforeEach(async () => {
  [phone, laptop] = [await device(), await device()];
  phone.setUp(178);
  phone.signIn();
  phone.eat('Dal');
  await sync(phone);
});
afterEach(() => {
  phone.stop();
  laptop.stop();
});

it('shows the same data on a fresh device', async () => {
  phone.set({ waterGoalMl: 2500 });
  await sync(phone);
  expect(await laptop.drive.restoreFromDrive()).toBe(true);
  expect(laptop.foods()).toEqual(['Dal']);
  expect(laptop.repo.getProfile()?.heightCm).toBe(178);
  expect(laptop.settingsNow().waterGoalMl).toBe(2500);
});

it('passes adds, edits and deletes both ways, then goes quiet', async () => {
  laptop.signIn();
  await sync(laptop);
  const roti = laptop.eat('Roti');
  await sync(laptop, phone);
  expect(phone.foods()).toEqual(['Dal', 'Roti']);
  await tick();
  phone.repo.updateLogEntry(roti, { name: 'Phulka' });
  phone.repo.deleteLogEntry(phone.repo.listLog('2026-01-05').find((e) => e.name === 'Dal')!.id);
  await sync(phone, laptop);
  expect(laptop.foods()).toEqual(['Phulka']);

  const before = uploads;
  await sync(phone, laptop, phone, laptop, phone, laptop);
  expect(uploads).toBe(before);
});

it('keeps both sides when each changed something', async () => {
  laptop.signIn();
  await sync(laptop, phone);
  phone.eat('Poha');
  laptop.eat('Idli');
  await sync(phone, laptop, phone);
  expect(phone.foods()).toEqual(['Dal', 'Idli', 'Poha']);
  expect(laptop.foods()).toEqual(['Dal', 'Idli', 'Poha']);
});

it('recovers when both uploaded at the same moment', async () => {
  laptop.signIn();
  await sync(laptop, phone);
  const stale = remote!;
  phone.eat('Poha');
  await sync(phone);
  // The laptop read Drive before the phone's upload landed, then overwrote it.
  const landed = remote;
  remote = stale;
  laptop.eat('Idli');
  await sync(laptop);
  expect(landed!.body).toContain('Poha');
  expect(remote!.body).not.toContain('Poha');
  await sync(phone, laptop);
  expect(laptop.foods()).toEqual(['Dal', 'Idli', 'Poha']);
});

it('keeps the profile, goal and one set of habits when a set-up laptop joins', async () => {
  await tick();
  laptop.setUp(190);
  laptop.eat('Toast');
  const [habit] = laptop.habits.listHabits().filter((h) => h.kind === 'manual');
  laptop.habits.setManualDone(habit.id, '2026-01-05', true);
  laptop.signIn();
  await sync(laptop, phone, laptop, phone);
  for (const d of [phone, laptop]) {
    expect(d.repo.getProfile()?.heightCm).toBe(178);
    expect(d.sqlite.testDb.getAllSync("SELECT id FROM phases WHERE status = 'active' AND deleted_at IS NULL")).toHaveLength(1);
    expect(d.foods()).toEqual(['Dal', 'Toast']);
    expect(d.habits.listHabits()).toHaveLength(5);
    const kept = d.habits.listHabits().find((h) => h.kind === 'manual')!;
    expect(d.habits.manualDone('2026-01-05').has(kept.id)).toBe(true);
  }
  expect(phone.repo.getActivePhase()?.id).toBe(laptop.repo.getActivePhase()?.id);
  const before = uploads;
  await sync(phone, laptop, phone);
  expect(uploads).toBe(before);
});

it('syncs settings that matter, leaves the look alone and never drops phone-only features', async () => {
  const phoneOnly = phone.settingsNow().enabledModules.includes('wearables');
  expect(phoneOnly).toBe(true);
  laptop.signIn();
  await sync(laptop, phone);
  await tick();
  laptop.set({ pregnant: true, appearance: 'light', enabledModules: ['food', 'habits'] });
  await sync(laptop, phone);
  expect(phone.settingsNow()).toMatchObject({ pregnant: true, appearance: 'dark' });
  expect([...phone.settingsNow().enabledModules].sort()).toEqual(expect.arrayContaining(['food', 'habits', 'wearables']));
  expect(phone.settingsNow().enabledModules).not.toContain('water');
});

it('turns on Nutrients for a backup made before it existed, but respects a newer choice', async () => {
  const file = JSON.parse(remote!.body);
  const modules = async (schema: number) => {
    remote = { ...remote!, body: JSON.stringify({ ...file, schema, settings: { ...file.settings, enabledModules: ['food', 'water'] } }) };
    await laptop.drive.restoreFromDrive();
    await laptop.drive.syncDrive(); // The one a restore starts, which uploads.
    return laptop.settingsNow().enabledModules;
  };
  expect(await modules(10)).toContain('nutrients');
  expect(await modules(11)).not.toContain('nutrients');
});

it('stops, and does not bring the copy back, after it is deleted from Drive', async () => {
  laptop.signIn();
  await sync(laptop, phone);
  remote = null;
  const before = uploads;
  await sync(laptop);
  expect(laptop.settingsNow().drive.enabled).toBe(false);
  expect(laptop.drive.useDrive.getState().attention?.message).toMatch(/deleted/);
  expect(laptop.foods()).toEqual(['Dal']);
  expect(uploads).toBe(before);
});

it('asks for an update instead of losing data when the other device is newer', async () => {
  remote = { ...remote!, modifiedTime: 'later', body: JSON.stringify({ ...JSON.parse(remote!.body), schema: 999 }) };
  phone.eat('Poha');
  const before = uploads;
  await tick();
  await phone.drive.syncDrive();
  expect(phone.drive.useDrive.getState().error).toMatch(/newer Metakai/);
  expect(uploads).toBe(before);
});

it('uploads again after a failed upload', async () => {
  const working = globalThis.fetch;
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/upload/')) throw new Error('offline');
    return working(url, init);
  }) as never;
  phone.eat('Poha');
  await phone.drive.syncDrive();
  expect(phone.drive.useDrive.getState()).toMatchObject({ error: 'offline', dirty: true });
  globalThis.fetch = working;
  await sync(phone);
  expect(remote!.body).toContain('Poha');
});
