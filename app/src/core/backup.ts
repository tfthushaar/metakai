import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { dateKey } from '../lib/dates';
import { getDb, notify, SYNCED_TABLES, type TableName } from './db/database';
import { MODULES, type ModuleId } from './features/registry';
import { bodySummary } from './goals/summary';
import { useSettings } from './store/settings';

/**
 * A backup is one JSON file: every synced table, the app settings and (optionally) progress photos.
 * Restoring merges by row id; the newer copy of a row wins, except the profile and active phase,
 * which the backup always provides.
 */
const FORMAT = 1;
const APP = 'metakai';

type Row = Record<string, string | number | null>;

interface Backup {
  app: typeof APP;
  format: number;
  schema: number;
  exportedAt: string;
  settings: Record<string, unknown>;
  /** When the shared settings last changed; missing until they do on a device that syncs. */
  settingsAt?: string | null;
  tables: Partial<Record<TableName, Row[]>>;
  photos?: Record<string, string>;
  /** For other tools such as the Life Dashboard; restore ignores it. */
  summary?: ReturnType<typeof bodySummary> | null;
}

/** Database version that came with the Nutrients feature. */
const NUTRIENTS_SCHEMA = 11;

/** Settings that belong to this phone rather than to the user's data. */
const DEVICE_SETTINGS = ['authMode', 'onboarded', 'appLock', 'drive', 'leaderboard', 'watch'];
/** Saved in backups, but left alone by sync: a phone and a laptop can differ in how they look and remind. */
const LOOK_AND_FEEL = ['appearance', 'darkStyle', 'textScale', 'haptics', 'reduceMotion', 'startTab', 'reminders', 'gpsVoice'];
const isShared = (key: string) => !DEVICE_SETTINGS.includes(key) && !LOOK_AND_FEEL.includes(key);

/** Whether a setting that syncs between devices is different. */
export function sharedSettingsDiffer(a: object, b: object): boolean {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return Object.keys(x).some((k) => isShared(k) && typeof x[k] !== 'function' && x[k] !== y[k]);
}

// A summary that can't be computed must never stop a backup.
function safeSummary() {
  try {
    return bodySummary();
  } catch {
    return null;
  }
}

const schemaVersion = () => getDb().getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;

function settingsSnapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(useSettings.getState())) {
    if (typeof v !== 'function' && !DEVICE_SETTINGS.includes(k)) out[k] = v;
  }
  return out;
}

function snapshotTables(): { tables: Partial<Record<TableName, Row[]>>; records: number } {
  const tables: Partial<Record<TableName, Row[]>> = {};
  let records = 0;
  for (const t of SYNCED_TABLES) {
    const rows = getDb()
      .getAllSync<Row>(`SELECT * FROM ${t}`)
      .map(({ synced_at: _s, user_id: _u, ...rest }) => rest as Row);
    tables[t] = rows;
    records += rows.filter((r) => r.deleted_at == null).length;
  }
  return { tables, records };
}

/** The whole database and settings as JSON, without photo files. */
export function snapshotJson(): string {
  const { tables } = snapshotTables();
  const data: Backup = { app: APP, format: FORMAT, schema: schemaVersion(), exportedAt: new Date().toISOString(), settings: settingsSnapshot(), settingsAt: useSettings.getState().drive.settingsAt ?? null, tables, summary: safeSummary() };
  return JSON.stringify(data);
}

export const photoDirectory = () => {
  const dir = new Directory(Paths.document, 'progress-photos');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

export interface BackupSummary {
  records: number;
  photos: number;
}

/** Web: hands a file to the browser as a download. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Web: lets the user choose a file and returns its text, or null if they didn't pick one. */
function pickTextFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? await file.text() : null);
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/** Writes a backup file to the cache and opens the share sheet so the user can save it anywhere. */
export async function exportBackup(includePhotos: boolean): Promise<BackupSummary> {
  if (Platform.OS === 'web') {
    const { tables, records } = snapshotTables();
    const data: Backup = { app: APP, format: FORMAT, schema: schemaVersion(), exportedAt: new Date().toISOString(), settings: settingsSnapshot(), tables, summary: safeSummary() };
    download(`metakai-backup-${dateKey()}.json`, JSON.stringify(data));
    return { records, photos: 0 };
  }
  const dir = new Directory(Paths.cache, 'backups');
  if (!dir.exists) dir.create({ intermediates: true });
  const file = new File(dir, `metakai-backup-${dateKey()}.json`);
  if (file.exists) file.delete();
  file.create();

  const { tables, records } = snapshotTables();
  const head: Omit<Backup, 'photos'> = { app: APP, format: FORMAT, schema: schemaVersion(), exportedAt: new Date().toISOString(), settings: settingsSnapshot(), tables, summary: safeSummary() };
  // Photos are streamed one at a time so a large library never sits in memory as one string.
  const json = JSON.stringify(head);
  file.write(json.slice(0, -1) + ',"photos":{');
  let photos = 0;
  if (includePhotos) {
    for (const p of tables.progress_photos ?? []) {
      if (p.deleted_at != null || typeof p.local_path !== 'string') continue;
      const src = new File(p.local_path);
      if (!src.exists) continue;
      file.write(`${photos ? ',' : ''}${JSON.stringify(p.id)}:${JSON.stringify(await src.base64())}`, { append: true });
      photos++;
    }
  }
  file.write('}}', { append: true });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save Metakai backup', UTI: 'public.json' });
  }
  return { records, photos };
}

const columnsOf = (t: TableName) => getDb().getAllSync<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);

export class NewerVersionError extends Error {}

function parse(text: string): Backup {
  let data: Backup;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not a Metakai backup.');
  }
  if (data?.app !== APP || typeof data.tables !== 'object') throw new Error('This file is not a Metakai backup.');
  if (data.format > FORMAT || data.schema > schemaVersion()) throw new NewerVersionError('This backup is from a newer version of Metakai. Update the app first.');
  return data;
}

/** Opens the file picker and restores the chosen backup. Returns null if the user cancelled. */
export async function pickAndRestoreBackup(): Promise<BackupSummary | null> {
  if (Platform.OS === 'web') {
    const text = await pickTextFile();
    return text == null ? null : restoreBackup(text);
  }
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'application/octet-stream', 'text/plain', '*/*'] });
  if (picked.canceled) return null;
  return restoreBackup(await picked.result.text());
}

/**
 * - `restore`: the user chose this backup, so its profile, current goal and settings replace ours.
 * - `join`: the first time this device meets the user's Drive. The same, unless it already has that profile.
 * - `sync`: devices keeping up with each other. The newest edit wins everywhere.
 */
export type RestoreMode = 'restore' | 'join' | 'sync';

export interface RestoreSummary extends BackupSummary {
  /** This device has something the backup doesn't, so it is worth uploading. */
  ahead: boolean;
}

/** The web can't list phone-only features, so a list without any says nothing about them: keep this device's. */
function mergeModules(incoming: ModuleId[], replace: boolean): ModuleId[] {
  const phoneOnly = (m: ModuleId) => !!MODULES[m]?.phoneOnly;
  if (replace && incoming.some(phoneOnly)) return incoming;
  return [...incoming.filter((m) => !phoneOnly(m)), ...useSettings.getState().enabledModules.filter(phoneOnly)];
}

/** Two devices each create the starter habits. Keeps the oldest of each, with the ticks of both. */
function mergeSameHabits(): boolean {
  const db = getDb();
  const kept = new Map<string, string>();
  let merged = false;
  for (const h of db.getAllSync<{ id: string; name: string; kind: string }>('SELECT id, name, kind FROM habits WHERE deleted_at IS NULL AND archived_at IS NULL ORDER BY created_at, id')) {
    const key = h.kind === 'manual' ? `manual:${h.name.trim().toLowerCase()}` : h.kind;
    const first = kept.get(key);
    if (!first) {
      kept.set(key, h.id);
      continue;
    }
    const now = new Date().toISOString();
    db.runSync('UPDATE habit_logs SET habit_id = ?, updated_at = ? WHERE habit_id = ?', [first, now, h.id]);
    db.runSync('UPDATE habits SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, h.id]);
    merged = true;
  }
  return merged;
}

/** Merges a backup into this device. */
export async function restoreBackup(text: string, mode: RestoreMode = 'restore'): Promise<RestoreSummary> {
  const data = parse(text);
  const db = getDb();
  const theirs = (data.tables.profile ?? []).filter((r) => r.deleted_at == null);
  const mine = db.getFirstSync<{ id: string }>('SELECT id FROM profile WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1');
  const replace = mode === 'restore' || (mode === 'join' && theirs.length > 0 && !theirs.some((r) => r.id === mine?.id));
  // The web build keeps no photo files; backups restored there skip them.
  const photoDir = Platform.OS === 'web' ? null : photoDirectory();

  // Write photo files first so rows can point at them.
  const photoPaths = new Map<string, string>();
  for (const [id, b64] of photoDir ? Object.entries(data.photos ?? {}) : []) {
    if (!/^[\w-]+$/.test(id)) continue;
    const dest = new File(photoDir!, `${id}.jpg`);
    if (!dest.exists) {
      dest.create();
      dest.write(b64, { encoding: 'base64' });
    }
    photoPaths.set(id, dest.uri);
  }

  let records = 0;
  let ahead = false;
  const touched = new Set<TableName>();
  db.withTransactionSync(() => {
    for (const table of SYNCED_TABLES) {
      const rows = data.tables[table];
      if (!rows?.length) continue;
      const cols = columnsOf(table).filter((c) => c !== 'synced_at' && c !== 'user_id');
      if (replace && table === 'profile' && theirs.length > 0) db.runSync('DELETE FROM profile');
      if (replace && table === 'phases' && rows.some((r) => r.status === 'active' && r.deleted_at == null)) {
        const ids = rows.map((r) => r.id);
        db.runSync(
          `UPDATE phases SET status = 'completed', end_date = COALESCE(end_date, ?), updated_at = ?
           WHERE status = 'active' AND id NOT IN (${ids.map(() => '?').join(',')})`,
          [dateKey(), new Date().toISOString(), ...(ids as string[])],
        );
        touched.add('phases');
      }

      const local = new Map(db.getAllSync<{ id: string; updated_at: string }>(`SELECT id, updated_at FROM ${table}`).map((r) => [r.id, r.updated_at]));
      for (const row of rows) {
        if (typeof row.id !== 'string' || typeof row.updated_at !== 'string') continue;
        const ours = local.get(row.id);
        if (ours != null && ours >= row.updated_at) continue;
        const r = { ...row };
        if (table === 'progress_photos') {
          // File paths belong to this phone: keep ours unless the backup brought the file.
          const path = ours != null ? db.getFirstSync<{ local_path: string | null }>('SELECT local_path FROM progress_photos WHERE id = ?', [row.id])?.local_path : null;
          r.local_path = photoPaths.get(row.id) ?? path ?? null;
        }
        const keys = cols.filter((c) => c in r);
        db.runSync(
          `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})
           ON CONFLICT(id) DO UPDATE SET ${keys.map((k) => `${k} = excluded.${k}`).join(', ')}, synced_at = NULL`,
          keys.map((k) => r[k] ?? null),
        );
        touched.add(table);
        if (row.deleted_at == null) records++;
      }
    }

    // Two devices merged: keep one profile and one active goal, the most recently edited.
    const profiles = db.getAllSync<{ id: string }>('SELECT id FROM profile WHERE deleted_at IS NULL ORDER BY updated_at DESC');
    for (const p of profiles.slice(1)) db.runSync('DELETE FROM profile WHERE id = ?', [p.id]);
    const active = db.getAllSync<{ id: string }>("SELECT id FROM phases WHERE status = 'active' AND deleted_at IS NULL ORDER BY updated_at DESC");
    const now = new Date().toISOString();
    for (const p of active.slice(1)) {
      db.runSync("UPDATE phases SET status = 'completed', end_date = COALESCE(end_date, ?), updated_at = ? WHERE id = ?", [dateKey(), now, p.id]);
      touched.add('phases');
    }
    if (touched.has('habits') && mergeSameHabits()) touched.add('habit_logs');

    // Anything newer here than in the backup, or a second profile there that was dropped here.
    ahead = theirs.length > 1;
    for (const table of SYNCED_TABLES) {
      if (ahead) break;
      const known = new Map((data.tables[table] ?? []).map((r) => [r.id, String(r.updated_at)]));
      ahead = db.getAllSync<{ id: string; updated_at: string }>(`SELECT id, updated_at FROM ${table}`).some((r) => r.updated_at > (known.get(r.id) ?? ''));
    }
    const kept = db.getFirstSync<{ id: string }>('SELECT id FROM profile WHERE deleted_at IS NULL');
    if (theirs.length > 0 && kept?.id !== theirs[0].id) ahead = true;
  });

  const settings = useSettings.getState();
  const [here, there] = [settings.drive.settingsAt ?? '', data.settingsAt ?? ''];
  if (replace || there > here) {
    const restored: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data.settings ?? {})) if (replace ? !DEVICE_SETTINGS.includes(k) : isShared(k)) restored[k] = v;
    if (Array.isArray(restored.enabledModules)) {
      const modules = mergeModules(restored.enabledModules as ModuleId[], replace);
      // The backup can't mention a feature it predates, so turn it on as an app update would.
      const addNutrients = data.schema < NUTRIENTS_SCHEMA && data.settings.preset !== 'minimal' && modules.includes('food') && !modules.includes('nutrients');
      restored.enabledModules = addNutrients ? [...modules, 'nutrients'] : modules;
    }
    settings.set(restored as never);
    if (mode !== 'restore') settings.set({ drive: { ...useSettings.getState().drive, settingsAt: there || null } });
  } else if (here > there) ahead = true;
  if (touched.size) notify(...touched);
  return { records, photos: photoPaths.size, ahead };
}
