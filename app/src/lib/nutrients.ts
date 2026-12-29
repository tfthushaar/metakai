/**
 * Vitamins, minerals and protein quality. A nutrient that isn't known is left out, never counted as zero.
 *
 * Protein quality follows the FAO's DIAAS idea: digestible amino acids are added up over the day, then the scarcest one is
 * compared with what an adult needs per gram of protein. Dal and rice each lack what the other has, so together they score
 * higher. Digestibility is for the food's whole protein, not each amino acid, so this is an estimate and not a true DIAAS.
 */
import type { Sex } from './energy';

export const MICROS = ['iron', 'calcium', 'zinc', 'magnesium', 'potassium', 'folate', 'vitA', 'vitC', 'vitD', 'vitB12'] as const;
export const LIMITS = ['sodium', 'satFat'] as const;
const AMINO = ['lys', 'saa', 'thr', 'trp'] as const;
export const NUTRIENT_KEYS = [...MICROS, ...LIMITS, 'sugar', ...AMINO] as const;

export type Micro = (typeof MICROS)[number];
export type Limit = (typeof LIMITS)[number];
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type Nutrients = Partial<Record<NutrientKey, number>>;

export const NUTRIENT_INFO: Record<Micro | Limit | 'sugar', { label: string; unit: string }> = {
  iron: { label: 'Iron', unit: 'mg' },
  calcium: { label: 'Calcium', unit: 'mg' },
  zinc: { label: 'Zinc', unit: 'mg' },
  magnesium: { label: 'Magnesium', unit: 'mg' },
  potassium: { label: 'Potassium', unit: 'mg' },
  folate: { label: 'Folate', unit: 'µg' },
  vitA: { label: 'Vitamin A', unit: 'µg' },
  vitC: { label: 'Vitamin C', unit: 'mg' },
  vitD: { label: 'Vitamin D', unit: 'IU' },
  vitB12: { label: 'Vitamin B12', unit: 'µg' },
  sodium: { label: 'Sodium', unit: 'mg' },
  satFat: { label: 'Saturated fat', unit: 'g' },
  sugar: { label: 'Sugar (all kinds)', unit: 'g' },
};

export function scaleNutrients(n: Nutrients, k: number): Nutrients {
  const out: Nutrients = {};
  for (const key of NUTRIENT_KEYS) if (n[key] != null) out[key] = n[key]! * k;
  return out;
}

/** Reads nutrients saved as JSON, dropping anything that isn't a sensible number. */
export function parseNutrients(json: string | null | undefined): Nutrients | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const out: Nutrients = {};
    for (const key of NUTRIENT_KEYS) {
      const v = raw?.[key];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[key] = v;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/* ---------------- targets ---------------- */

export type NutrientTargets = Record<Micro | Limit, number>;

const row = (iron: number, calcium: number, zinc: number, magnesium: number, folate: number, vitA: number, vitC: number, vitB12: number) => ({
  iron, calcium, zinc, magnesium, folate, vitA, vitC, vitB12, vitD: 600, potassium: 3500, sodium: 2000,
});

/**
 * Recommended daily amounts from "Nutrient Requirements for Indians", ICMR-NIN 2020. Its iron and zinc figures allow for the
 * lower absorption from mostly plant-based diets. Sodium is a limit, and so is saturated fat, at 10% of calories (WHO).
 */
const RDA = {
  male: { adult: row(19, 1000, 17, 440, 300, 1000, 80, 2.2), teen: row(26, 1050, 17.6, 440, 340, 1000, 85, 2.2), young: row(22, 1000, 14.3, 345, 285, 930, 70, 2.2) },
  female: { adult: row(29, 1000, 13.2, 370, 220, 840, 65, 2.2), teen: row(32, 1050, 14.2, 380, 270, 860, 70, 2.2), young: row(30, 1000, 12.8, 340, 245, 890, 65, 2.2) },
};
// The app has one switch for pregnant or breastfeeding, so this takes the higher figure of the two.
const PREGNANT = row(27, 1200, 14.5, 440, 570, 950, 115, 3.2);

export function nutrientTargets(p: { sex: Sex; age: number; pregnant?: boolean }, kcal: number): NutrientTargets {
  const base = p.pregnant ? PREGNANT : RDA[p.sex][p.age >= 19 ? 'adult' : p.age >= 16 ? 'teen' : 'young'];
  return { ...base, satFat: Math.round((kcal * 0.1) / 9) };
}

/* ---------------- totals ---------------- */

export interface NutrientSource {
  kcal: number;
  protein: number;
  nutrients: Nutrients | null;
}

export interface NutrientTotals {
  amount: Nutrients;
  /** Share of calories from food where this nutrient is known, 0 to 1. */
  known: Partial<Record<NutrientKey, number>>;
}

export function sumNutrients(items: NutrientSource[]): NutrientTotals {
  const kcal = items.reduce((s, i) => s + i.kcal, 0);
  const amount: Nutrients = {};
  const known: NutrientTotals['known'] = {};
  for (const key of NUTRIENT_KEYS) {
    const have = items.filter((i) => i.nutrients?.[key] != null);
    if (have.length === 0) continue;
    amount[key] = have.reduce((s, i) => s + i.nutrients![key]!, 0);
    known[key] = kcal > 0 ? have.reduce((s, i) => s + i.kcal, 0) / kcal : 1;
  }
  return { amount, known };
}

/** Share of all calories that comes from food with vitamin and mineral data. */
export function nutrientCoverage(items: NutrientSource[]): number {
  const kcal = items.reduce((s, i) => s + i.kcal, 0);
  return kcal > 0 ? items.filter((i) => i.nutrients && MICROS.some((m) => i.nutrients![m] != null)).reduce((s, i) => s + i.kcal, 0) / kcal : 0;
}

/* ---------------- protein quality ---------------- */

/** mg needed per g of protein: FAO 2013 pattern for older children, adolescents and adults. */
const PATTERN: Record<(typeof AMINO)[number], number> = { lys: 48, saa: 23, thr: 25, trp: 6.6 };
export const AMINO_LABEL: Record<(typeof AMINO)[number], string> = { lys: 'lysine', saa: 'methionine and cysteine', thr: 'threonine', trp: 'tryptophan' };

export interface ProteinQuality {
  /** 0 to 1. */
  score: number;
  /** Grams the body can fully use. */
  usable: number;
  /** The scarcest amino acid, when it holds the score below 1. */
  limiting: (typeof AMINO)[number] | null;
  /** Share of the protein that could be scored. */
  known: number;
}

/** Null when most of the protein comes from food without amino acid data. */
export function proteinQuality(items: NutrientSource[]): ProteinQuality | null {
  const total = items.reduce((s, i) => s + i.protein, 0);
  const rated = items.filter((i) => i.protein > 0 && AMINO.every((a) => i.nutrients?.[a] != null));
  const protein = rated.reduce((s, i) => s + i.protein, 0);
  if (total <= 0 || protein / total < 0.6) return null;
  let score = Infinity;
  let limiting: ProteinQuality['limiting'] = null;
  for (const a of AMINO) {
    const ratio = (rated.reduce((s, i) => s + i.nutrients![a]!, 0) * 1000) / protein / PATTERN[a];
    if (ratio < score) {
      score = ratio;
      limiting = a;
    }
  }
  const capped = Math.min(1, score);
  return { score: capped, usable: total * capped, limiting: score < 1 ? limiting : null, known: protein / total };
}

export function qualityLabel(score: number): 'High' | 'Good' | 'Fair' | 'Low' {
  return score >= 0.95 ? 'High' : score >= 0.75 ? 'Good' : score >= 0.6 ? 'Fair' : 'Low';
}

/* ---------------- suggestions ---------------- */

export const DIETS = ['Vegetarian', 'Vegetarian with eggs', 'Vegan', 'Jain'] as const;
export type Diet = (typeof DIETS)[number];

/** a: any diet, r: has a root vegetable (not Jain), d: dairy, e: egg, m: meat or fish. */
const SOURCES: Record<Micro, [string, 'a' | 'r' | 'd' | 'e' | 'm'][]> = {
  iron: [['soya chunks', 'a'], ['rajma or chana', 'a'], ['bajra', 'a'], ['methi', 'a'], ['mutton', 'm']],
  calcium: [['ragi', 'a'], ['paneer', 'd'], ['curd', 'd'], ['sesame seeds', 'a'], ['methi or chaulai', 'a']],
  zinc: [['pumpkin seeds', 'a'], ['cashews', 'a'], ['chana', 'a'], ['mutton', 'm'], ['paneer', 'd']],
  magnesium: [['pumpkin seeds', 'a'], ['almonds', 'a'], ['soya chunks', 'a'], ['whole-wheat roti', 'a'], ['spinach', 'a']],
  potassium: [['coconut water', 'a'], ['rajma', 'a'], ['banana', 'a'], ['potato', 'r'], ['spinach', 'a']],
  folate: [['moong or chana dal', 'a'], ['rajma', 'a'], ['spinach', 'a'], ['peanuts', 'a'], ['beetroot', 'r']],
  vitA: [['spinach', 'a'], ['pumpkin', 'a'], ['mango', 'a'], ['carrot', 'r'], ['eggs', 'e']],
  vitC: [['guava', 'a'], ['capsicum', 'a'], ['orange', 'a'], ['papaya', 'a'], ['lemon', 'a']],
  vitD: [['some sunlight', 'a'], ['fortified milk', 'd'], ['eggs', 'e'], ['oily fish', 'm']],
  vitB12: [['milk', 'd'], ['curd', 'd'], ['paneer', 'd'], ['eggs', 'e'], ['fish', 'm'], ['fortified food or a supplement', 'a']],
};

const EXCLUDES: Record<Diet, string> = { Vegetarian: 'em', 'Vegetarian with eggs': 'm', Vegan: 'dem', Jain: 'erm' };

export function goodSources(key: Micro, prefs: string[], limit = 3): string[] {
  const no = prefs.map((p) => EXCLUDES[p as Diet] ?? '').join('');
  return SOURCES[key].filter(([, kind]) => !no.includes(kind)).slice(0, limit).map(([name]) => name);
}
