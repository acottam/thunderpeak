import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import {
  fetchActivities,
  fetchHikeDifficulties,
  fetchVisit,
  logActivity,
  logHike,
  type Activity,
  type HikeDifficulty,
  type VisitDetails,
} from '@/api/logging';
import { useAuth } from '@/auth/AuthContext';
import { LoadState } from '@/components/LoadState';
import { colors, radius, spacing } from '@/theme';
import { formatDate, formatPoints } from '@/utils/format';

type Data = { hikes: HikeDifficulty[]; activities: Activity[]; visit: VisitDetails };

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

// Log hikes (one per difficulty) and activities (one of each) against a visit
// (POST /visits/:id/hikes and /visits/:id/activities in docs/api.md).
export default function LogActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visitId = Number(id);
  const { status, authFetch } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hikeIds, setHikeIds] = useState<Set<number>>(new Set());
  const [activityIds, setActivityIds] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [hikes, activities, visit] = await Promise.all([
      fetchHikeDifficulties(),
      fetchActivities(),
      fetchVisit(authFetch, visitId),
    ]);
    return { hikes, activities, visit };
  }, [authFetch, visitId]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    let active = true;
    load().then(
      (d) => active && setData(d),
      (e: unknown) => active && setError(messageOf(e, 'Could not load activities.')),
    );
    return () => {
      active = false;
    };
  }, [status, load, attempt]);

  if (status === 'signedOut') {
    return (
      <View style={styles.center}>
        <Text style={styles.sectionTitle}>Sign in to log activities</Text>
        <Pressable style={styles.saveButton} onPress={() => router.push('/login')} accessibilityRole="button">
          <Text style={styles.saveButtonText}>Sign in</Text>
        </Pressable>
      </View>
    );
  }

  if (!data) {
    const retry = () => {
      setError(null);
      setAttempt((n) => n + 1);
    };
    return <LoadState error={error} loadingText="Loading activities…" onRetry={retry} />;
  }

  const loggedHikes = new Set(data.visit.hikes.map((h) => h.hike_difficulty_id));
  const loggedActivities = new Set(data.visit.activities.map((a) => a.activity_id));

  const toggle = (set: Set<number>, update: (s: Set<number>) => void, itemId: number) => {
    const next = new Set(set);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    update(next);
  };

  const selectedHikes = data.hikes.filter((h) => hikeIds.has(h.id));
  const selectedActivities = data.activities.filter((a) => activityIds.has(a.id));
  const selectedCount = selectedHikes.length + selectedActivities.length;
  const selectedPoints = [...selectedHikes, ...selectedActivities].reduce((sum, item) => sum + item.base_points, 0);

  const onSave = async () => {
    setSaving(true);
    setSaveError(null);
    const failures: string[] = [];
    // One request per item. A 409 means it is already logged, which is what the person wanted.
    const save = async (name: string, request: () => Promise<unknown>) => {
      try {
        await request();
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 409)) failures.push(`${name}: ${messageOf(e, 'failed')}`);
      }
    };
    for (const h of selectedHikes) await save(`${h.name} hike`, () => logHike(authFetch, visitId, h.id));
    for (const a of selectedActivities) await save(a.name, () => logActivity(authFetch, visitId, a.id));
    setSaving(false);

    if (failures.length === 0) {
      // The visit screen reloads on focus and shows the points each item earned.
      router.back();
      return;
    }
    setSaveError(`Some items were not saved. ${failures.join('. ')}`);
    // Show what did save as logged, and keep only the failed ones selected.
    try {
      const visit = await fetchVisit(authFetch, visitId);
      setData({ ...data, visit });
      setHikeIds(new Set([...hikeIds].filter((x) => !visit.hikes.some((h) => h.hike_difficulty_id === x))));
      setActivityIds(new Set([...activityIds].filter((x) => !visit.activities.some((a) => a.activity_id === x))));
    } catch {
      // Keep the current view.
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.muted}>
          {data.visit.park_name} · {formatDate(data.visit.visited_date)}
        </Text>

        <Text style={styles.sectionTitle}>Hike</Text>
        <Text style={styles.muted}>One hike per difficulty on each visit.</Text>
        <View style={styles.chips}>
          {data.hikes.map((h) => {
            const logged = loggedHikes.has(h.id);
            const selected = hikeIds.has(h.id);
            return (
              <Pressable
                key={h.id}
                style={[styles.chip, selected && styles.chipSelected, logged && styles.chipLogged]}
                onPress={() => toggle(hikeIds, setHikeIds, h.id)}
                disabled={logged || saving}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected || logged, disabled: logged }}
                accessibilityLabel={`${h.name} hike, ${formatPoints(h.base_points)}${logged ? ', already logged' : ''}`}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {logged ? '✓ ' : ''}
                  {h.name} {h.base_points}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { marginTop: spacing.md }]}>Other activities</Text>
        <View style={styles.card}>
          {data.activities.map((a, index) => {
            const logged = loggedActivities.has(a.id);
            const selected = activityIds.has(a.id);
            return (
              <Pressable
                key={a.id}
                style={({ pressed }) => [
                  styles.activityRow,
                  index === data.activities.length - 1 && { borderBottomWidth: 0 },
                  pressed && !logged && styles.pressed,
                ]}
                onPress={() => toggle(activityIds, setActivityIds, a.id)}
                disabled={logged || saving}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected || logged, disabled: logged }}
                accessibilityLabel={`${a.name}, ${formatPoints(a.base_points)}${logged ? ', already logged' : ''}`}
              >
                <View style={[styles.checkbox, (selected || logged) && styles.checkboxOn, logged && styles.checkboxLogged]}>
                  {selected || logged ? <Text style={styles.checkmark}>✓</Text> : null}
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.activityName, logged && styles.loggedText]}>{a.name}</Text>
                  {logged ? <Text style={styles.note}>Already logged</Text> : null}
                </View>
                <Text style={[styles.activityPoints, logged && styles.loggedText]}>{formatPoints(a.base_points)}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {saveError ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}
        <Pressable
          style={({ pressed }) => [
            styles.saveButton,
            (selectedCount === 0 || saving) && styles.saveDisabled,
            pressed && styles.pressed,
          ]}
          onPress={onSave}
          disabled={selectedCount === 0 || saving}
          accessibilityRole="button"
          accessibilityState={{ disabled: selectedCount === 0, busy: saving }}
        >
          {saving ? (
            <ActivityIndicator color={colors.primaryText} />
          ) : (
            <Text style={styles.saveButtonText}>
              {selectedCount === 0 ? 'Select something to log' : `Save (+${selectedPoints})`}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  note: { fontSize: 12, color: colors.textMuted },
  error: { fontSize: 13, color: colors.danger },
  pressed: { opacity: 0.7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipLogged: { borderColor: colors.border, backgroundColor: colors.chip },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  chipTextSelected: { color: colors.primaryText },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary },
  checkboxLogged: { backgroundColor: colors.textMuted, borderColor: colors.textMuted },
  checkmark: { color: colors.primaryText, fontWeight: '800', fontSize: 14 },
  activityName: { fontSize: 15, fontWeight: '600', color: colors.text },
  activityPoints: { fontSize: 14, fontWeight: '700', color: colors.text },
  loggedText: { color: colors.textMuted },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  saveDisabled: { opacity: 0.5 },
  saveButtonText: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
});
