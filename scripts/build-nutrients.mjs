#!/usr/bin/env node
/**
 * Builds app/src/modules/food/data/ingredients.json, the raw ingredients dishes are calculated from.
 *
 *   node scripts/build-nutrients.mjs FoodData_Central_sr_legacy_food_json_2018-04.json
 *
 * Source: USDA FoodData Central, SR Legacy (public domain), from https://fdc.nal.usda.gov/download-datasets
 * Per 100 g raw and edible. Unenriched rows are chosen for flour, rice and pasta: India's aren't enriched like the US ones.
 *
 * Protein quality: grams of digestible lysine, sulphur amino acids, threonine and tryptophan, using the true protein
 * digestibility in FAO/WHO reports (egg 97%, dairy 95%, meat and fish 94%, rice 88%, whole wheat 86%, white flour 96%,
 * maize 85%, oats 86%, millet 79%, beans 78%, peas 88%, peanuts 94%, soy 86%). Foods they don't list count as 80%.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DIGEST = { egg: 0.97, dairy: 0.95, meat: 0.94, rice: 0.88, wheat: 0.86, maida: 0.96, maize: 0.85, oats: 0.86, millet: 0.79, pulse: 0.78, pea: 0.88, peanut: 0.94, soy: 0.86, other: 0.8 };

// id, USDA number, digestibility class, "names", { aa: take the amino acid pattern from this USDA row, set: corrected values }
const ROWS = [
  // Vegetables
  ['okra', 11278, 'other', 'okra, bhindi, lady finger'],
  ['bottle_gourd', 11218, 'other', 'bottle gourd, lauki, ghiya, dudhi, round gourd, tinda, ash gourd, petha'],
  ['ridge_gourd', 11220, 'other', 'ridge gourd, turai, tori, sponge gourd, gilki', { aa: 11477, set: { vitA: 20 } }],
  ['pointed_gourd', 11477, 'other', 'pointed gourd, parwal, ivy gourd, kundru, tindora, zucchini, snake gourd'],
  ['bitter_gourd', 11024, 'other', 'bitter gourd, karela, bitter melon', { aa: 11477, set: { satFat: 0, sugar: 2 } }],
  ['eggplant', 11209, 'other', 'eggplant, baingan, brinjal, aubergine'],
  ['cauliflower', 11135, 'other', 'cauliflower, gobi, phool gobi'],
  ['cabbage', 11109, 'other', 'cabbage, patta gobi, band gobi'],
  ['potato', 11352, 'other', 'potato, aloo'],
  ['sweet_potato', 11507, 'other', 'sweet potato, shakarkandi'],
  ['green_peas', 11304, 'pea', 'green peas, peas, matar'],
  ['carrot', 11124, 'other', 'carrot, gajar'],
  ['tomato', 11529, 'other', 'tomato, tamatar, tomato puree'],
  ['onion', 11282, 'other', 'onion, pyaz'],
  ['spring_onion', 11291, 'other', 'spring onion, scallion, hara pyaz'],
  ['spinach', 11457, 'other', 'spinach, palak'],
  ['mustard_greens', 11270, 'other', 'mustard greens, sarson, sarson saag', { aa: 11457 }],
  // No USDA row for the leaves: minerals and vitamins typical of Indian food tables.
  ['fenugreek_leaves', 11457, 'other', 'fenugreek leaves, methi, methi leaves', { set: { kcal: 34, protein: 3.7, carbs: 4.4, fat: 0.8, fiber: 4.9, iron: 5.7, calcium: 274, vitC: 58, folate: 75, sodium: 57 } }],
  ['amaranth_leaves', 11003, 'other', 'amaranth leaves, chaulai, bathua, leafy greens', { set: { fiber: 2, sugar: 1 } }],
  ['pumpkin', 11422, 'other', 'pumpkin, kaddu, sitaphal sabzi'],
  ['taro', 11518, 'other', 'taro root, arbi, colocasia'],
  ['yam', 11601, 'other', 'yam, jimikand, suran'],
  ['green_beans', 11052, 'other', 'green beans, french beans, beans, cluster beans, gawar, sem'],
  ['radish', 11430, 'other', 'radish, mooli'],
  ['beetroot', 11080, 'other', 'beetroot, beet, chukandar'],
  ['drumstick', 11620, 'other', 'drumstick, moringa pods, sahjan', { aa: 11477, set: { sugar: 0 } }],
  ['capsicum', 11333, 'other', 'capsicum, bell pepper, shimla mirch'],
  ['green_chilli', 11670, 'other', 'green chilli, green chili, hari mirch'],
  ['ginger', 11216, 'other', 'ginger, adrak, ginger garlic paste'],
  ['garlic', 11215, 'other', 'garlic, lehsun'],
  ['coriander_leaves', 11165, 'other', 'coriander leaves, cilantro, dhania', { aa: 11457 }],
  ['mint', 2064, 'other', 'mint, pudina', { set: { sugar: 0 } }],
  ['mushroom', 11260, 'other', 'mushroom, button mushroom'],
  ['sweet_corn', 11167, 'maize', 'sweet corn, corn kernels, bhutta'],
  ['raw_jackfruit', 9144, 'other', 'raw jackfruit, jackfruit, kathal', { set: { vitD: 0 } }],
  ['raw_banana', 9277, 'other', 'raw banana, plantain, kachha kela', { aa: 9040 }],
  ['cucumber', 11205, 'other', 'cucumber, kheera'],
  ['broccoli', 11090, 'other', 'broccoli'],
  ['lettuce', 11253, 'other', 'lettuce'],
  // Pulses and soy
  ['chickpeas', 16056, 'pulse', 'chickpeas, kabuli chana, chole, black chickpeas, kala chana, chana dal, split chickpeas, bengal gram'],
  ['besan', 16157, 'pulse', 'besan, gram flour, chickpea flour', { aa: 16056 }],
  ['toor_dal', 16101, 'pulse', 'toor dal, arhar dal, pigeon peas, tur dal'],
  ['moong_dal', 16080, 'pulse', 'moong dal, mung beans, moong, green gram'],
  ['masoor_dal', 16144, 'pulse', 'masoor dal, red lentils, lentils'],
  ['urad_dal', 16083, 'pulse', 'urad dal, black gram, papad, urad dal papad'],
  ['kidney_beans', 16027, 'pulse', 'kidney beans, rajma'],
  ['lobia', 16062, 'pulse', 'lobia, black eyed peas, cowpeas, moth beans'],
  ['dried_peas', 16085, 'pulse', 'dried peas, white peas, vatana, split peas'],
  ['moong_sprouts', 11043, 'pulse', 'moong sprouts, bean sprouts, sprouts'],
  ['soya_chunks', 16117, 'soy', 'soya chunks, soy chunks, textured soy, nutrela, soya granules, soy keema'],
  ['tofu', 16427, 'soy', 'tofu, soya paneer'],
  ['soybean', 16108, 'soy', 'soybeans'],
  // Grains
  ['rice', 20444, 'rice', 'rice, white rice, basmati rice, rice flour, flattened rice, poha, puffed rice, murmura, idli rice'],
  ['brown_rice', 20036, 'rice', 'brown rice'],
  ['atta', 20080, 'wheat', 'atta, whole wheat flour, wheat flour, broken wheat, dalia'],
  ['maida', 20481, 'maida', 'maida, refined flour, all purpose flour, white flour, bread, noodles'],
  ['suji', 20466, 'maida', 'suji, semolina, rava, vermicelli, sevai'],
  ['pasta', 20420, 'maida', 'pasta'],
  ['maize_flour', 20016, 'maize', 'maize flour, makki atta, corn flour, cornmeal'],
  ['jowar', 20648, 'millet', 'jowar, sorghum flour', { set: { vitD: 0 } }],
  // USDA only lists common millet. Minerals for these two are typical of Indian food tables.
  ['bajra', 20031, 'millet', 'bajra, pearl millet, millet', { set: { iron: 6.4, calcium: 27, zinc: 2.8 } }],
  ['ragi', 20031, 'millet', 'ragi, finger millet, nachni', { set: { kcal: 321, protein: 7.2, carbs: 72, fat: 1.9, fiber: 11.2, iron: 4.6, calcium: 364, zinc: 2.5, magnesium: 146, potassium: 443 } }],
  ['oats', 8120, 'oats', 'oats, rolled oats'],
  ['quinoa', 20035, 'other', 'quinoa'],
  ['sabudana', 20068, 'other', 'sabudana, tapioca pearls, sago'],
  // Dairy and eggs. Curd takes milk's amino acids: the USDA curd row has an implausibly low tryptophan.
  ['milk', 1211, 'dairy', 'milk, whole milk'],
  ['skim_milk', 1151, 'dairy', 'skimmed milk, skim milk'],
  ['curd', 1116, 'dairy', 'curd, dahi, yogurt, buttermilk', { aa: 1211 }],
  ['greek_yogurt', 1256, 'dairy', 'greek yogurt, hung curd', { aa: 1211 }],
  // Unsalted Indian paneer, worked out from milk: about 5.8x its protein and fat, 70% of that calcium, little of its potassium.
  ['paneer', 1211, 'dairy', 'paneer, chenna, cottage cheese', { set: { kcal: 265, protein: 18.3, carbs: 1.2, fat: 20.8, fiber: 0, satFat: 12.5, sugar: 1.2, iron: 0.2, calcium: 460, zinc: 2, magnesium: 25, potassium: 100, sodium: 25, vitA: 200, vitC: 0, vitD: 0.6 * 40, vitB12: 1, folate: 15 } }],
  ['khoya', 1211, 'dairy', 'khoya, mawa, milk powder', { scale: 4.4 }],
  ['cream', 1053, 'dairy', 'cream, malai, fresh cream', { aa: 1211 }],
  ['cheese', 1270, 'dairy', 'cheese, cheddar cheese'],
  ['processed_cheese', 1253, 'dairy', 'processed cheese, cheese slice'],
  ['cottage_cheese', 1015, 'dairy', 'low fat cottage cheese'],
  ['whey', 14066, 'dairy', 'whey, whey protein, protein powder', { aa: 1211 }],
  ['egg', 1123, 'egg', 'egg, whole egg'],
  ['egg_white', 1124, 'egg', 'egg white'],
  // Meat and fish
  ['chicken', 5062, 'meat', 'chicken, chicken breast, boneless chicken'],
  ['chicken_thigh', 5096, 'meat', 'chicken thigh, chicken leg, chicken curry cut'],
  ['mutton', 17168, 'meat', 'mutton, goat, lamb, keema, mutton keema', { set: { sugar: 0, magnesium: 22, vitD: 0 } }],
  ['beef', 23562, 'meat', 'beef, buff'],
  ['turkey', 5219, 'meat', 'turkey'],
  ['fish', 15261, 'meat', 'fish, tilapia, basa, pomfret'],
  ['rohu', 15008, 'meat', 'rohu, carp, katla, hilsa, freshwater fish', { set: { vitD: 3 * 40 } }],
  ['salmon', 15236, 'meat', 'salmon, oily fish, mackerel, sardine'],
  ['tuna', 15121, 'meat', 'tuna'],
  ['prawns', 15149, 'meat', 'prawns, shrimp'],
  ['sausage', 7928, 'meat', 'sausage', { set: { vitD: 0 } }],
  // Nuts, seeds, coconut
  ['peanuts', 16087, 'peanut', 'peanuts, groundnut, moongphali, peanut powder'],
  ['peanut_butter', 16398, 'peanut', 'peanut butter'],
  ['almonds', 12061, 'other', 'almonds, badam'],
  ['cashews', 12087, 'other', 'cashews, cashew nuts, kaju, cashew paste'],
  ['walnuts', 12155, 'other', 'walnuts, akhrot'],
  ['sesame', 12023, 'other', 'sesame seeds, til'],
  ['poppy_seeds', 2033, 'other', 'poppy seeds, khus khus, posto', { set: { vitD: 0 } }],
  ['chia', 12006, 'other', 'chia seeds', { set: { sugar: 0, vitA: 0, vitD: 0, folate: 49 } }],
  ['flax', 12220, 'other', 'flax seeds, alsi'],
  ['pumpkin_seeds', 12014, 'other', 'pumpkin seeds'],
  ['makhana', 12013, 'other', 'makhana, fox nuts', { set: { sugar: 0, fiber: 5 } }],
  ['coconut', 12104, 'other', 'coconut, grated coconut, fresh coconut'],
  ['coconut_milk', 12117, 'other', 'coconut milk'],
  // Fat, sugar, salt, spice
  ['oil', 4506, 'other', 'oil, cooking oil, sunflower oil, vegetable oil, refined oil'],
  ['mustard_oil', 4583, 'other', 'mustard oil', { set: { vitD: 0 } }],
  ['coconut_oil', 4047, 'other', 'coconut oil', { set: { vitD: 0 } }],
  ['olive_oil', 4053, 'other', 'olive oil'],
  ['ghee', 1323, 'other', 'ghee, clarified butter', { set: { magnesium: 0, potassium: 5, zinc: 0, vitA: 840, vitD: 0, folate: 0, vitB12: 0 } }],
  ['butter', 1145, 'other', 'butter'],
  ['mayonnaise', 4025, 'egg', 'mayonnaise, mayo'],
  ['sugar', 19335, 'other', 'sugar'],
  ['jaggery', 19334, 'other', 'jaggery, gur'],
  ['honey', 19296, 'other', 'honey'],
  ['salt', 2047, 'other', 'salt'],
  ['spices', 2014, 'other', 'spices, masala, cumin, jeera, garam masala, spice mix, coriander powder, turmeric, mustard seeds', { aa: 2043, set: { vitD: 0 } }],
  ['tamarind', 9322, 'other', 'tamarind, imli', { aa: 11529 }],
  ['ketchup', 11935, 'other', 'ketchup, tomato sauce'],
  // Fruit
  ['banana', 9040, 'other', 'banana, ripe banana'],
  ['apple', 9003, 'other', 'apple'],
  ['orange', 9200, 'other', 'orange'],
  ['mango', 9176, 'other', 'mango'],
  ['papaya', 9226, 'other', 'papaya'],
  ['watermelon', 9326, 'other', 'watermelon'],
  ['grapes', 9132, 'other', 'grapes'],
  ['pomegranate', 9286, 'other', 'pomegranate', { aa: 9040 }],
  ['guava', 9139, 'other', 'guava'],
  ['dates', 9087, 'other', 'dates, khajur'],
  ['raisins', 9298, 'other', 'raisins, kishmish'],
  ['strawberries', 9316, 'other', 'strawberries, berries'],
  ['avocado', 9037, 'other', 'avocado'],
  ['lemon_juice', 9152, 'other', 'lemon juice, nimbu', { aa: 11529 }],
  ['orange_juice', 9206, 'other', 'orange juice'],
  // Drinks and snacks
  ['coconut_water', 12119, 'other', 'coconut water'],
  ['tea', 14355, 'other', 'tea, brewed tea', { set: { vitD: 0 } }],
  ['coffee', 14209, 'other', 'coffee, brewed coffee'],
  ['cola', 14148, 'other', 'cola'],
  ['beer', 14003, 'other', 'beer'],
  ['wine', 14096, 'other', 'wine'],
  ['popcorn', 19806, 'maize', 'popcorn', { set: { vitD: 0 } }],
  ['potato_chips', 19411, 'other', 'potato chips'],
  ['dark_chocolate', 19904, 'other', 'dark chocolate', { aa: 19165, set: { vitD: 0, folate: 12 } }],
  ['milk_chocolate', 19120, 'other', 'milk chocolate', { aa: 1211 }],
  ['cocoa', 19165, 'other', 'cocoa powder'],
  ['ice_cream', 19095, 'dairy', 'ice cream'],
];

const SIMPLE = { kcal: 208, protein: 203, carbs: 205, fat: 204, fiber: 291, satFat: 606, sugar: 269, iron: 303, calcium: 301, zinc: 309, magnesium: 304, potassium: 306, sodium: 307, vitC: 401, vitB12: 418, folate: 435 };
export const KEYS = [...Object.keys(SIMPLE), 'vitA', 'vitD', 'lys', 'saa', 'thr', 'trp'];

const foods = new Map(JSON.parse(readFileSync(process.argv[2], 'utf8')).SRLegacyFoods.map((f) => [f.ndbNumber, new Map(f.foodNutrients.filter((n) => n.amount != null).map((n) => [Number(n.nutrient.number), n.amount]))]));
const round = (n) => (n == null ? null : Number(n.toPrecision(3)));
const missing = [];

const rows = ROWS.map(([id, ndb, digest, names, { aa, set, scale = 1 } = {}]) => {
  const n = foods.get(ndb);
  if (!n) throw new Error(`${id}: no USDA row ${ndb}`);
  const v = Object.fromEntries(Object.entries(SIMPLE).map(([k, code]) => [k, n.get(code)]));
  // Carotene converts to vitamin A at 6:1 in the ICMR-NIN 2020 tables the targets come from; USDA's own total uses 12:1.
  v.vitA = n.has(321) ? (n.get(319) ?? 0) + n.get(321) / 6 + ((n.get(322) ?? 0) + (n.get(334) ?? 0)) / 12 : n.get(320);
  v.vitD = n.get(324) ?? (n.has(328) ? n.get(328) * 40 : undefined);
  if (scale !== 1) for (const k of Object.keys(v)) v[k] *= scale;
  Object.assign(v, set);
  // Digestible amino acids in g, scaled to this food's protein when the pattern is borrowed.
  const a = foods.get(aa ?? ndb);
  const per = (v.protein / a.get(203)) * DIGEST[digest];
  if (v.protein > 0) {
    if (a.has(505) && a.has(502) && a.has(501) && a.has(506)) Object.assign(v, { lys: a.get(505) * per, saa: (a.get(506) + (a.get(507) ?? 0)) * per, thr: a.get(502) * per, trp: a.get(501) * per });
  } else Object.assign(v, { lys: 0, saa: 0, thr: 0, trp: 0 });
  const gaps = KEYS.filter((k) => v[k] == null);
  if (gaps.length) missing.push(`${id}: ${gaps.join(', ')}`);
  return [id, names, ...KEYS.map((k) => round(v[k]))];
});

const out = new URL('../app/src/modules/food/data/ingredients.json', import.meta.url);
writeFileSync(out, `{\n"keys": ${JSON.stringify(KEYS)},\n"rows": [\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n}\n`);
console.log(`${rows.length} ingredients. Unknown values:\n${missing.join('\n') || 'none'}`);
