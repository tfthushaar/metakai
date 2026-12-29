import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LogEntry } from '../../core/db/repo';
import { useQuery } from '../../core/db/useQuery';
import { useBody } from '../../core/goals/useBody';
import { useTheme } from '../../core/theme/ThemeProvider';
import { RADIUS, SPACE } from '../../core/theme/typography';
import { ageFromBirthDate } from '../../lib/energy';
import { NUTRIENT_INFO, nutrientTargets, proteinQuality, qualityLabel, type NutrientTargets } from '../../lib/nutrients';
import { useSettings } from '../../core/store/settings';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { Text } from '../../ui/Text';
import { lowNutrients, weekFoods, withNutrients } from './nutrition';

/** Daily vitamin and mineral targets for this profile, or null before there is one. */
export function useNutrientTargets(): NutrientTargets | null {
  const { profile, targets } = useBody();
  const pregnant = useSettings((s) => s.pregnant);
  const kcal = targets?.kcal ?? 2000;
  return useMemo(
    () => (profile ? nutrientTargets({ sex: profile.sex, age: ageFromBirthDate(profile.birthDate), pregnant: profile.sex === 'female' && pregnant }, kcal) : null),
    [profile, pregnant, kcal],
  );
}

export function NutrientCard({ entries, day, index }: { entries: LogEntry[]; day: string; index: number }) {
  const { colors } = useTheme();
  const router = useRouter();
  const targets = useNutrientTargets();
  const week = useQuery(['log_entries'], () => weekFoods(day), [day]);
  const quality = useMemo(() => proteinQuality(withNutrients(entries)), [entries]);
  if (!targets) return null;

  const low = lowNutrients(week.foods, week.days, targets).slice(0, 3);
  const lines = [
    quality && `Protein quality ${qualityLabel(quality.score).toLowerCase()}: about ${Math.round(quality.usable)} g usable`,
    low.length > 0 && `Low this week: ${low.map((k) => NUTRIENT_INFO[k].label).join(', ')}`,
  ].filter(Boolean);

  return (
    <Card index={index} style={{ marginTop: SPACE.md }} onPress={() => router.push({ pathname: '/nutrients', params: { date: day } })}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.fill }]}>
          <Icon name="pill" size={18} color={colors.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="headline">Nutrients</Text>
          {(lines.length ? lines : ['Vitamins, minerals and protein quality']).map((l) => (
            <Text key={String(l)} variant="footnote" tone="secondary">
              {l}
            </Text>
          ))}
        </View>
        <Icon name="chevronRight" size={18} color={colors.textTertiary} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  icon: { width: 38, height: 38, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
});
