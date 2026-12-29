import Storage from '../../core/store/kv';

import { routeChat } from '../../core/aiRouter';
import { sanitize, SCHEMA, SHAPE_HINT, SYSTEM, toItem, type AiItem } from './aiMeal';
import type { Food } from './foods';
import type { MealHint, ParsedItem } from './parse';

/** Recent answers, so re-analysing the same text never spends quota. */
const CACHE_KEY = 'metakai.aiMealCache';
/** Answers from before dishes came with ingredients. */
const OLD_CACHE_KEY = 'metakai.aiCache';
const CACHE_SIZE = 100;
type Cached = { items: AiItem[]; meal: MealHint; at: number };
const cacheKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

function readCache(): Record<string, Cached> {
  try {
    return JSON.parse(Storage.getItemSync(CACHE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function writeCache(text: string, value: Omit<Cached, 'at'>) {
  const cache = readCache();
  cache[cacheKey(text)] = { ...value, at: Date.now() };
  const kept = Object.entries(cache)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, CACHE_SIZE);
  try {
    Storage.removeItemSync(OLD_CACHE_KEY);
    Storage.setItemSync(CACHE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Cache is best-effort.
  }
}

async function viaOwnKeys(text: string) {
  const raw = await routeChat({ system: SYSTEM, user: text.slice(0, 1000), schema: SCHEMA, shapeHint: SHAPE_HINT, outputTokens: 3500, timeoutMs: 30_000 });
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    throw new Error('AI returned an unreadable answer. Try rephrasing.');
  }
}

/** AI reads the text; the app's own foods and ingredients supply the numbers. */
export async function parseWithAi(text: string, extraFoods: Food[] = []): Promise<{ items: ParsedItem[]; meal: MealHint }> {
  const cached = readCache()[cacheKey(text)];
  const data = cached ?? (await viaOwnKeys(text));
  if (!cached && data.items.length) writeCache(text, data);
  return { items: data.items.map((i) => toItem(i, extraFoods)), meal: data.meal };
}
