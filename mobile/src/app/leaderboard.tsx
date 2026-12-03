import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { fetchLeaderboard, type Leaderboard, type LeaderboardEntry } from '@/api/leaderboard';
import { useAuth } from '@/auth/AuthContext';
import { LoadState } from '@/components/LoadState';
import { colors, radius, spacing } from '@/theme';
import { formatPoints } from '@/utils/format';

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : 'Could not load the leaderboard.';
}

// Global and per-park rankings (GET /leaderboard in docs/api.md).
// Opened with ?park_id=1 from a park screen, it can switch between that park and all parks.
export default function LeaderboardScreen() {
  const params = useLocalSearchParams<{ park_id?: string }>();
  const parkId = Number(params.park_id) > 0 ? Number(params.park_id) : undefined;
  const { status, user, authFetch } = useAuth();
  const signedIn = status === 'signedIn';
  const [scope, setScope] = useState<'park' | 'global'>(parkId ? 'park' : 'global');
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const selectedPark = scope === 'park' ? parkId : undefined;

  const load = useCallback(
    () => fetchLeaderboard(signedIn ? authFetch : null, selectedPark),
    [signedIn, authFetch, selectedPark],
  );

  // Reload on focus and when the scope or sign-in changes. Wait for the saved session first,
  // so a signed-in person doesn't briefly see the signed-out version.
  useFocusEffect(
    useCallback(() => {
      if (status === 'loading') return;
      let active = true;
      load().then(
        (b) => {
          if (!active) return;
          setBoard(b);
          setError(null);
        },
        (e: unknown) => {
          if (active) setError(messageOf(e));
        },
      );
      return () => {
        active = false;
      };
    }, [status, load]),
  );

  const switchScope = (next: 'park' | 'global') => {
    if (next === scope) return;
    setBoard(null);
    setError(null);
    setScope(next);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      setBoard(await load());
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setRefreshing(false);
    }
  };

  const tabs = parkId ? (
    <View style={styles.tabs} accessibilityRole="tablist">
      <Tab label={board?.park_name ?? 'This park'} active={scope === 'park'} onPress={() => switchScope('park')} />
      <Tab label="All parks" active={scope === 'global'} onPress={() => switchScope('global')} />
    </View>
  ) : null;

  if (!board || board.scope !== scope) {
    const retry = () => {
      setError(null);
      load().then(setBoard, (e: unknown) => setError(messageOf(e)));
    };
    return (
      <View style={styles.flex}>
        {tabs ? <View style={styles.tabsAlone}>{tabs}</View> : null}
        <LoadState error={error} loadingText="Loading leaderboard…" onRetry={retry} />
      </View>
    );
  }

  const myName = user?.username.toLowerCase();
  const isMe = (entry: LeaderboardEntry) => signedIn && entry.username.toLowerCase() === myName;
  const meInList = board.entries.some(isMe);

  return (
    <FlatList
      data={board.entries}
      keyExtractor={(e) => e.username}
      contentContainerStyle={styles.list}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {tabs}
          <Text style={styles.subtitle}>
            {board.scope === 'park'
              ? `Points earned at ${board.park_name}: check-ins, hikes, activities and wildlife.`
              : 'Total points across every park.'}
          </Text>
          {error ? <Text style={styles.error}>Could not refresh: {error}</Text> : null}
        </View>
      }
      renderItem={({ item }) => <Row entry={item} highlight={isMe(item)} />}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.muted}>No one has scored here yet. Check in to be the first.</Text>
          {board.scope === 'park' ? null : (
            <Pressable onPress={() => router.navigate('/')} accessibilityRole="link">
              <Text style={styles.link}>Browse parks</Text>
            </Pressable>
          )}
        </View>
      }
      ListFooterComponent={<MyRank board={board} signedIn={signedIn} meInList={meInList} />}
    />
  );
}

function Tab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.tab, active && styles.tabActive]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Row({ entry, highlight }: { entry: LeaderboardEntry; highlight: boolean }) {
  const label = `${entry.rank === null ? 'Unranked' : `Rank ${entry.rank}`}, ${entry.username}${highlight ? ' (you)' : ''}, ${formatPoints(entry.total_points)}`;
  return (
    <View style={[styles.row, highlight && styles.rowMe]} accessible accessibilityLabel={label}>
      <Text style={[styles.rank, entry.rank !== null && entry.rank <= 3 && styles.rankTop]}>
        {entry.rank === null ? '–' : entry.rank}
      </Text>
      <View style={styles.flex}>
        <Text style={styles.username} numberOfLines={1}>
          {entry.username}
          {highlight ? <Text style={styles.you}> (you)</Text> : null}
        </Text>
        <Text style={styles.muted}>
          {entry.visit_count} {entry.visit_count === 1 ? 'check-in' : 'check-ins'}
        </Text>
      </View>
      <Text style={styles.points}>{formatPoints(entry.total_points)}</Text>
    </View>
  );
}

// "Your rank" below the list: the signed-in user's row from `me` when it isn't in the top entries.
function MyRank({ board, signedIn, meInList }: { board: Leaderboard; signedIn: boolean; meInList: boolean }) {
  if (!signedIn) {
    return (
      <View style={styles.footer}>
        <Pressable onPress={() => router.push('/login')} accessibilityRole="link">
          <Text style={styles.link}>Sign in to see your rank</Text>
        </Pressable>
      </View>
    );
  }
  if (!board.me || meInList) return null;

  return (
    <View style={styles.footer}>
      <Text style={styles.sectionTitle}>Your rank</Text>
      {board.me.rank === null ? (
        <Text style={styles.muted}>
          {board.scope === 'park'
            ? 'You haven’t scored at this park yet. Check in here to get on the board.'
            : 'You haven’t scored yet. Check in at a park to get on the board.'}
        </Text>
      ) : (
        <Row entry={board.me} highlight />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  header: { gap: spacing.md, marginBottom: spacing.md },
  tabsAlone: { padding: spacing.lg, paddingBottom: 0 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.chip,
    borderRadius: radius.pill,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  tab: { flex: 1, borderRadius: radius.pill, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontSize: 14, fontWeight: '700', color: colors.text },
  tabTextActive: { color: colors.primaryText },
  subtitle: { fontSize: 14, color: colors.textMuted },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  rowMe: { borderColor: colors.primary, backgroundColor: colors.chip },
  rank: { width: 32, fontSize: 18, fontWeight: '800', color: colors.textMuted, textAlign: 'center' },
  rankTop: { color: colors.accent },
  username: { fontSize: 15, fontWeight: '700', color: colors.text },
  you: { color: colors.primary, fontWeight: '700' },
  points: {
    backgroundColor: colors.accent,
    color: colors.text,
    fontWeight: '700',
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  muted: { fontSize: 13, color: colors.textMuted },
  error: { fontSize: 13, color: colors.danger },
  link: { color: colors.primary, fontWeight: '700' },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  footer: { marginTop: spacing.xl, gap: spacing.sm },
});
