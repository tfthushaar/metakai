import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getProfile, listLog } from '../core/db/repo';
import { useQuery } from '../core/db/useQuery';
import { useTheme } from '../core/theme/ThemeProvider';
import { SPACE } from '../core/theme/typography';
import { dateKey, relativeDay } from '../lib/dates';
import { AMINO_LABEL, goodSources, LIMITS, MICROS, NUTRIENT_INFO, nutrientCoverage, proteinQuality, qualityLabel, sumNutrients, type Limit, type Micro } from '../lib/nutrients';
import { useNutrientTargets } from '../modules/food/NutrientCard';
import { ENOUGH_KNOWN, isLow, topSources, weekFoods, withNutrients } from '../modules/food/nutrition';
import { Card, SectionHeader } from '../ui/Card';
import { PressableScale } from '../ui/PressableScale';
import { ProgressBar } from '../ui/ProgressBar';
import { Screen } from '../ui/Screen';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Text } from '../ui/Text';

type Range = 'day' | 'week';

const amount = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-US') : String(+n.toFixed(1)));

export default function NutrientsScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ date?: string }>();
  const today = dateKey();
  const day = params.date ?? today;
  const [range, setRange] = useState<Range>('day');
  const [open, setOpen] = useState<string | null>(null);
  const targets = useNutrientTargets();
  const prefs = useQuery(['profile'], getProfile)?.dietaryPrefs ?? [];
  const { foods, days } = useQuery(['log_entries'], () => (range === 'week' ? weekFoods(day) : { foods: withNutrients(listLog(day)), days: 1 }), [range, day]);

  const totals = useMemo(() => sumNutrients(foods), [foods]);
  const quality = useMemo(() => proteinQuality(foods), [foods]);
  const covered = nutrientCoverage(foods);
  const protein = foods.reduce((s, f) => s + f.protein, 0) / Math.max(days, 1);

  const row = (key: Micro | Limit, i: number) => {
    if (!targets) return null;
    const { label, unit } = NUTRIENT_INFO[key];
    const have = (totals.amount[key] ?? 0) / Math.max(days, 1);
    const limit = (LIMITS as readonly string[]).includes(key);
    const enough = (totals.known[key] ?? 0) >= ENOUGH_KNOWN;
    const over = limit && have > targets[key];
    // Part of a day is always short, so only finished days are called low.
    const low = !limit && (range === 'week' || day < today) && isLow(key as Micro, totals, targets, days);
    const sources = open === key ? topSources(foods, key) : [];
    return (
      <PressableScale key={key} scaleTo={0.99} feedback="selection" accessibilityLabel={`${label}, ${amount(have)} of ${amount(targets[key])} ${unit}`} onPress={() => setOpen(open === key ? null : key)} style={{ gap: 6 }}>
        <View style={styles.head}>
          <Text variant="subhead" weight="medium">
            {label}
          </Text>
          <Text variant="subhead" weight="semibold" tabular tone={over ? 'warning' : 'primary'}>
            {amount(have)}
            <Text variant="subhead" tone="tertiary" tabular>{` / ${limit ? 'max ' : ''}${amount(targets[key])} ${unit}`}</Text>
          </Text>
        </View>
        <ProgressBar progress={have / targets[key]} color={over || low ? colors.warning : colors.success} height={6} delay={i * 30} />
        {!enough && (
          <Text variant="caption" tone="tertiary">
            Not known for much of this food, so the real amount may be higher.
          </Text>
        )}
        {low && <Text variant="caption" tone="secondary">{`Good sources: ${goodSources(key as Micro, prefs).join(', ')}`}</Text>}
        {open === key && (
          <Text variant="caption" tone="secondary">
            {sources.length ? `Mostly from ${sources.map((s) => `${s.name} (${Math.round(s.share * 100)}%)`).join(', ')}` : 'None in the food logged.'}
          </Text>
        )}
      </PressableScale>
    );
  };

  return (
    <Screen title="Nutrients" back>
      <SegmentedControl<Range>
        value={range}
        onChange={setRange}
        segments={[
          { value: 'day', label: relativeDay(day, today) },
          { value: 'week', label: '7-day average' },
        ]}
      />

      {foods.length === 0 || !targets ? (
        <Card style={{ marginTop: SPACE.md }}>
          <Text variant="headline">Nothing logged yet</Text>
          <Text variant="subhead" tone="secondary" style={{ marginTop: 4 }}>
            Log food to see its vitamins, minerals and protein quality.
          </Text>
        </Card>
      ) : (
        <>
          <Text variant="footnote" tone="secondary" style={{ marginTop: SPACE.md, paddingHorizontal: 4 }}>
            {`${range === 'week' ? `Average of ${days} logged ${days === 1 ? 'day' : 'days'}. ` : ''}Based on ${Math.round(covered * 100)}% of the calories. Quick adds and some packaged foods have no nutrient data.`}
          </Text>

          <SectionHeader title="Protein quality" />
          <Card>
            {quality ? (
              <View style={{ gap: SPACE.sm }}>
                <View style={styles.head}>
                  <Text variant="title3">{qualityLabel(quality.score)}</Text>
                  <Text variant="headline" tabular>{`${Math.round(quality.score * 100)}%`}</Text>
                </View>
                <ProgressBar progress={quality.score} color={colors.accent} height={8} />
                <Text variant="subhead" tone="secondary">
                  {`${Math.round(protein)} g eaten, about ${Math.round(quality.usable / Math.max(days, 1))} g fully usable.`}
                </Text>
                <Text variant="footnote" tone="secondary">
                  {quality.limiting
                    ? `Held back by ${AMINO_LABEL[quality.limiting]}. ${quality.limiting === 'lys' ? 'Dal, beans, soya, dairy or eggs with your roti and rice raise it.' : 'Roti or rice with your dal, or sesame, dairy or eggs, raise it.'}`
                    : 'Your foods cover each other’s missing amino acids.'}
                </Text>
              </View>
            ) : (
              <Text variant="subhead" tone="secondary">
                Too little of this protein comes from food with amino acid data.
              </Text>
            )}
          </Card>

          <SectionHeader title="Vitamins and minerals" />
          <Card>
            <View style={{ gap: SPACE.lg }}>{MICROS.map(row)}</View>
          </Card>

          <SectionHeader title="Keep an eye on" />
          <Card>
            <View style={{ gap: SPACE.lg }}>
              {LIMITS.map(row)}
              {totals.amount.sugar != null && (
                <View style={styles.head}>
                  <Text variant="subhead" weight="medium">
                    {NUTRIENT_INFO.sugar.label}
                  </Text>
                  <Text variant="subhead" weight="semibold" tabular>{`${amount(totals.amount.sugar / Math.max(days, 1))} g`}</Text>
                </View>
              )}
            </View>
          </Card>

          <Text variant="footnote" tone="secondary" style={{ marginTop: SPACE.lg, paddingHorizontal: 4 }}>
            Estimates from typical recipes, not a diagnosis. Targets are the ICMR-NIN 2020 recommended amounts for your age and sex, which cover nearly everyone, so a little under is often fine. Supplements and vitamin D from sunlight aren’t
            counted. Talk to a doctor before taking supplements for a low number here.
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: SPACE.sm },
});
