import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { fetchVisit, type VisitDetails } from '@/api/logging';
import { useAuth } from '@/auth/AuthContext';
import { LoadState } from '@/components/LoadState';
import { colors, radius, spacing } from '@/theme';
import { formatDate, formatPoints } from '@/utils/format';

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Could not load this visit.';
}

// One check-in with its hikes, activities and sightings (GET /visits/:id in docs/api.md).
export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visitId = Number(id);
  const { status, authFetch } = useAuth();
  const signedIn = status === 'signedIn';
  const [visit, setVisit] = useState<VisitDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setVisit(await fetchVisit(authFetch, visitId));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) setNotFound(true);
      else setError(messageOf(e));
    }
  }, [authFetch, visitId]);

  // Reload whenever the screen comes back into view, so new items show up after logging.
  useFocusEffect(
    useCallback(() => {
      if (signedIn) load();
    }, [signedIn, load]),
  );

  if (status === 'signedOut') {
    return (
      <View style={styles.center}>
        <Text style={styles.sectionTitle}>Sign in to see this visit</Text>
        <Pressable style={styles.primaryButton} onPress={() => router.push('/login')} accessibilityRole="button">
          <Text style={styles.primaryButtonText}>Sign in</Text>
        </Pressable>
      </View>
    );
  }

  if (notFound) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Not found' }} />
        <Text style={styles.sectionTitle}>Visit not found</Text>
        <Text style={styles.muted}>This visit doesn’t exist or belongs to another account.</Text>
      </View>
    );
  }

  if (!visit) {
    const retry = () => {
      setError(null);
      load();
    };
    return <LoadState error={error} loadingText="Loading visit…" onRetry={retry} />;
  }

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const params = { id: String(visit.id) };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Stack.Screen options={{ title: 'Visit' }} />

      <Pressable
        onPress={() => router.push({ pathname: '/parks/[id]', params: { id: String(visit.park_id) } })}
        accessibilityRole="link"
      >
        <Text style={styles.title}>{visit.park_name}</Text>
      </Pressable>
      <Text style={styles.muted}>Visited {formatDate(visit.visited_date)}</Text>

      <View style={styles.totalCard} accessible accessibilityLabel={`Visit total ${visit.total_points} points`}>
        <Text style={styles.totalNumber}>{visit.total_points}</Text>
        <Text style={styles.totalLabel}>points this visit</Text>
      </View>

      {error ? <Text style={styles.error}>Could not refresh: {error}</Text> : null}

      <Section title="Check-in">
        <Row
          name="Park check-in"
          points={visit.points_awarded}
          note={visit.points_awarded === 0 ? 'Park points already earned in the last 12 months' : undefined}
        />
      </Section>

      <Section title="Hikes" empty="No hikes logged yet.">
        {visit.hikes.map((h) => (
          <Row key={h.id} name={`${h.name} hike`} points={h.points_awarded} note={zeroNote(h.points_awarded, 'hike')} />
        ))}
      </Section>

      <Section title="Activities" empty="No activities logged yet.">
        {visit.activities.map((a) => (
          <Row key={a.id} name={a.name} points={a.points_awarded} note={zeroNote(a.points_awarded, 'activity')} />
        ))}
      </Section>

      <Section title="Wildlife" empty="No sightings logged yet.">
        {visit.sightings.map((s) => (
          <Row key={s.id} name={s.name} points={s.points_awarded} note={zeroNote(s.points_awarded, 'sighting')} />
        ))}
      </Section>

      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.primaryButton, styles.flex, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/visits/[id]/activity', params })}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>Log activity</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.primaryButton, styles.flex, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/visits/[id]/wildlife', params })}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>Add sighting</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function zeroNote(points: number, kind: 'hike' | 'activity' | 'sighting'): string | undefined {
  if (points > 0) return undefined;
  return kind === 'sighting'
    ? 'Already earned for this species here in the last 12 months'
    : 'Already earned on another check-in here the same day';
}

function Section({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode }) {
  const hasItems = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {hasItems ? <View style={styles.card}>{children}</View> : <Text style={styles.muted}>{empty}</Text>}
    </View>
  );
}

function Row({ name, points, note }: { name: string; points: number; note?: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${name}, ${formatPoints(points)}`}>
      <View style={styles.flex}>
        <Text style={styles.rowName}>{name}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      <Text style={points > 0 ? styles.points : styles.zero}>
        {points > 0 ? `+${formatPoints(points)}` : '0 pts'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  flex: { flex: 1 },
  title: { fontSize: 22, fontWeight: '800', color: colors.primary },
  muted: { fontSize: 14, color: colors.textMuted },
  error: { fontSize: 13, color: colors.danger },
  totalCard: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.lg, alignItems: 'center' },
  totalNumber: { fontSize: 40, fontWeight: '800', color: colors.primaryText },
  totalLabel: { fontSize: 14, fontWeight: '700', color: colors.primaryText },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowName: { fontSize: 15, fontWeight: '600', color: colors.text },
  note: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  points: {
    backgroundColor: colors.accent,
    color: colors.text,
    fontWeight: '700',
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  zero: { color: colors.textMuted, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  primaryButtonText: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
});
