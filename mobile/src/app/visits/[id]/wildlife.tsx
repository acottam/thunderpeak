import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { fetchAnimals, fetchVisit, logSighting, type Animal, type SightingResult, type VisitDetails } from '@/api/logging';
import { useAuth } from '@/auth/AuthContext';
import { LoadState } from '@/components/LoadState';
import { colors, radius, spacing } from '@/theme';
import { formatDate, formatPoints } from '@/utils/format';

type Data = { animals: Animal[]; visit: VisitDetails };

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

// Groups for the list, by rarity multiplier (seed.sql: apex 3+, notable 2+, the rest common).
function rarityOf(animal: Animal): 'Rare' | 'Notable' | 'Common' {
  if (animal.rarity_multiplier >= 3) return 'Rare';
  if (animal.rarity_multiplier >= 2) return 'Notable';
  return 'Common';
}

// Add a wildlife sighting to a visit (POST /visits/:id/sightings in docs/api.md).
// One per species per visit; points once per species and park in 12 months.
export default function WildlifeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visitId = Number(id);
  const { status, authFetch } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [result, setResult] = useState<SightingResult | null>(null);

  const load = useCallback(async () => {
    const [animals, visit] = await Promise.all([fetchAnimals(), fetchVisit(authFetch, visitId)]);
    return { animals, visit };
  }, [authFetch, visitId]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    let active = true;
    load().then(
      (d) => active && setData(d),
      (e: unknown) => active && setError(messageOf(e, 'Could not load the animal list.')),
    );
    return () => {
      active = false;
    };
  }, [status, load, attempt]);

  const sections = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const matches = data.animals.filter((a) => !q || a.name.toLowerCase().includes(q));
    return (['Rare', 'Notable', 'Common'] as const)
      .map((title) => ({ title, data: matches.filter((a) => rarityOf(a) === title) }))
      .filter((s) => s.data.length > 0);
  }, [data, query]);

  if (status === 'signedOut') {
    return (
      <View style={styles.center}>
        <Text style={styles.sectionTitle}>Sign in to add sightings</Text>
        <Pressable style={styles.addButton} onPress={() => router.push('/login')} accessibilityRole="button">
          <Text style={styles.addButtonText}>Sign in</Text>
        </Pressable>
      </View>
    );
  }

  if (!data) {
    const retry = () => {
      setError(null);
      setAttempt((n) => n + 1);
    };
    return <LoadState error={error} loadingText="Loading animals…" onRetry={retry} />;
  }

  const logged = new Set(data.visit.sightings.map((s) => s.animal_id));
  const selected = data.animals.find((a) => a.id === selectedId) ?? null;

  const onAdd = async () => {
    if (!selected) return;
    setSaving(true);
    setSaveError(null);
    setResult(null);
    try {
      const sighting = await logSighting(authFetch, visitId, selected.id);
      setResult(sighting);
      setSelectedId(null);
    } catch (e) {
      setSaveError(messageOf(e, 'Could not add the sighting.'));
    }
    // Refresh the logged list either way (a 409 means it was already there).
    try {
      setData({ ...data, visit: await fetchVisit(authFetch, visitId) });
    } catch {
      // Keep the current view.
    }
    setSaving(false);
  };

  return (
    <View style={styles.flex}>
      <SectionList
        sections={sections}
        keyExtractor={(a) => String(a.id)}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.muted}>
              {data.visit.park_name} · {formatDate(data.visit.visited_date)}
            </Text>
            <TextInput
              style={styles.search}
              value={query}
              onChangeText={setQuery}
              placeholder="Search animals"
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              clearButtonMode="while-editing"
              accessibilityLabel="Search animals"
            />
            {result ? <ResultBanner result={result} /> : null}
          </View>
        }
        renderSectionHeader={({ section }) => <Text style={styles.groupTitle}>{section.title}</Text>}
        renderItem={({ item }) => {
          const isLogged = logged.has(item.id);
          const isSelected = item.id === selectedId;
          return (
            <Pressable
              style={({ pressed }) => [
                styles.animalRow,
                isSelected && styles.animalSelected,
                pressed && !isLogged && styles.pressed,
              ]}
              onPress={() => setSelectedId(isSelected ? null : item.id)}
              disabled={isLogged || saving}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected, disabled: isLogged }}
              accessibilityLabel={`${item.name}, ${formatPoints(item.point_value)}${isLogged ? ', already logged on this visit' : ''}`}
            >
              <View style={styles.flex}>
                <Text style={[styles.animalName, isLogged && styles.loggedText]}>
                  {isLogged ? '✓ ' : ''}
                  {item.name}
                  {isLogged ? ' (already seen)' : ''}
                </Text>
                {item.description && !isLogged ? (
                  <Text style={styles.note} numberOfLines={1}>
                    {item.description}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.formula, isLogged && styles.loggedText]}>
                {item.base_points} × {item.rarity_multiplier} = {item.point_value}
              </Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={styles.muted}>No animals match “{query}”.</Text>}
      />

      <View style={styles.footer}>
        {saveError ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}
        <View style={styles.footerRow}>
          <Pressable
            style={({ pressed }) => [styles.doneButton, pressed && styles.pressed]}
            onPress={() => router.back()}
            accessibilityRole="button"
          >
            <Text style={styles.doneButtonText}>Done</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.addButton,
              styles.flex,
              (!selected || saving) && styles.disabled,
              pressed && styles.pressed,
            ]}
            onPress={onAdd}
            disabled={!selected || saving}
            accessibilityRole="button"
            accessibilityState={{ disabled: !selected, busy: saving }}
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryText} />
            ) : (
              <Text style={styles.addButtonText} numberOfLines={1}>
                {selected ? `Add ${selected.name} (+${selected.point_value})` : 'Pick an animal'}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function ResultBanner({ result }: { result: SightingResult }) {
  return (
    <View style={styles.result} accessibilityLiveRegion="polite">
      <Text style={styles.resultTitle}>
        {result.points_awarded > 0 ? `${result.name} added! +${formatPoints(result.points_awarded)}` : `${result.name} added`}
      </Text>
      <Text style={styles.body}>
        {result.points_awarded > 0
          ? result.next_eligible_date
            ? `Next points for a ${result.name} at this park from ${formatDate(result.next_eligible_date)}.`
            : ''
          : `No points this time: you already earned them for a ${result.name} at this park in the last 12 months.` +
            (result.next_eligible_date ? ` Next points from ${formatDate(result.next_eligible_date)}.` : '')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg, paddingBottom: spacing.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  groupTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  muted: { fontSize: 14, color: colors.textMuted },
  body: { fontSize: 14, lineHeight: 20, color: colors.text },
  note: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  error: { fontSize: 13, color: colors.danger },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  search: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.text,
  },
  animalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  animalSelected: { borderColor: colors.primary, backgroundColor: colors.chip },
  animalName: { fontSize: 15, fontWeight: '700', color: colors.text },
  formula: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  loggedText: { color: colors.textMuted },
  result: { backgroundColor: colors.chip, borderRadius: radius.sm, padding: spacing.md, gap: spacing.xs },
  resultTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  footerRow: { flexDirection: 'row', gap: spacing.md },
  doneButton: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  doneButtonText: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  addButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  addButtonText: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
});
