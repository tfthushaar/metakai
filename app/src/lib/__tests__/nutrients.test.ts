import { goodSources, nutrientCoverage, nutrientTargets, parseNutrients, proteinQuality, sumNutrients } from '../nutrients';

const food = (kcal: number, protein: number, nutrients: Parameters<typeof sumNutrients>[0][number]['nutrients']) => ({ kcal, protein, nutrients });

describe('sumNutrients', () => {
  it('keeps unknown apart from zero', () => {
    const t = sumNutrients([food(100, 0, { iron: 2, vitB12: 0 }), food(300, 0, { iron: 1 }), food(100, 0, null)]);
    expect(t.amount).toEqual({ iron: 3, vitB12: 0 });
    expect(t.known.iron).toBeCloseTo(0.8);
    expect(t.known.vitB12).toBeCloseTo(0.2);
    expect(t.amount.calcium).toBeUndefined();
    expect(nutrientCoverage([food(100, 0, { iron: 2 }), food(300, 0, null)])).toBeCloseTo(0.25);
    expect(nutrientCoverage([])).toBe(0);
  });
});

describe('proteinQuality', () => {
  // Digestible amino acids for 10 g of protein: one short of lysine, one short of sulphur amino acids.
  const grain = food(300, 10, { lys: 0.24, saa: 0.33, thr: 0.28, trp: 0.1 });
  const pulse = food(150, 10, { lys: 0.55, saa: 0.17, thr: 0.3, trp: 0.08 });

  it('scores foods together higher than either alone', () => {
    const [a, b, both] = [proteinQuality([grain])!, proteinQuality([pulse])!, proteinQuality([grain, pulse])!];
    expect(a).toMatchObject({ limiting: 'lys' });
    expect(a.score).toBeCloseTo(0.5);
    expect(b).toMatchObject({ limiting: 'saa' });
    expect(both.score).toBeGreaterThan(Math.max(a.score, b.score));
    expect(both.usable).toBeGreaterThan(a.usable + b.usable);
  });

  it('never counts more protein than was eaten', () => {
    expect(proteinQuality([food(100, 20, { lys: 3, saa: 2, thr: 2, trp: 1 })])).toMatchObject({ score: 1, usable: 20, limiting: null });
  });

  it('says nothing when most of the protein is unknown', () => {
    expect(proteinQuality([grain, food(200, 30, null)])).toBeNull();
    expect(proteinQuality([])).toBeNull();
  });
});

describe('nutrientTargets', () => {
  it('follows age, sex and pregnancy', () => {
    expect(nutrientTargets({ sex: 'male', age: 30 }, 2000)).toMatchObject({ iron: 19, zinc: 17, vitC: 80, vitD: 600, satFat: 22 });
    expect(nutrientTargets({ sex: 'female', age: 30 }, 2000)).toMatchObject({ iron: 29, folate: 220 });
    expect(nutrientTargets({ sex: 'female', age: 17 }, 2000).iron).toBe(32);
    expect(nutrientTargets({ sex: 'male', age: 14 }, 2000).iron).toBe(22);
    expect(nutrientTargets({ sex: 'female', age: 30, pregnant: true }, 2000)).toMatchObject({ folate: 570, calcium: 1200 });
  });
});

describe('goodSources', () => {
  it('respects the diet', () => {
    expect(goodSources('vitB12', ['Vegan'], 9)).toEqual(['fortified food or a supplement']);
    expect(goodSources('vitB12', ['Vegetarian'], 9)).not.toContain('eggs');
    expect(goodSources('vitB12', ['Vegetarian with eggs'], 9)).toContain('eggs');
    expect(goodSources('potassium', ['Jain'], 9)).not.toContain('potato');
    expect(goodSources('iron', [], 9)).toContain('mutton');
  });
});

it('reads stored nutrients safely', () => {
  expect(parseNutrients('{"iron":2,"calcium":-1,"zinc":"5","other":3}')).toEqual({ iron: 2 });
  expect(parseNutrients('not json')).toBeNull();
  expect(parseNutrients('null')).toBeNull();
  expect(parseNutrients(null)).toBeNull();
});
