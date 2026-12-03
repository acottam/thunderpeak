import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, Text, View } from 'react-native';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { colors } from '@/theme';

const headerLinkText = { color: colors.primaryText, fontWeight: '700' } as const;

// Always visible from the home page, signed in or not, so people can find the rankings.
function LeaderboardButton() {
  return (
    <Pressable
      onPress={() => router.push('/leaderboard')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Leaderboard"
    >
      <Text style={headerLinkText}>🏆 Leaderboard</Text>
    </Pressable>
  );
}

function AccountButton() {
  const { status, user } = useAuth();
  if (status === 'loading') return null;
  const signedIn = status === 'signedIn' && user;
  return (
    <Pressable
      onPress={() => router.push(signedIn ? '/score' : '/login')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={signedIn ? `My score, signed in as ${user.username}` : 'Sign in'}
    >
      <Text style={headerLinkText}>{signedIn ? 'My score' : 'Sign in'}</Text>
    </Pressable>
  );
}

// Home page header actions: the leaderboard and the account button. Native headers already
// leave a right margin; the web header doesn't, so add one there.
function HomeHeaderActions() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingRight: Platform.OS === 'web' ? 16 : 0 }}>
      <LeaderboardButton />
      <AccountButton />
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: colors.primaryText,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Park Catalog', headerRight: () => <HomeHeaderActions /> }} />
        <Stack.Screen name="parks/[id]" options={{ title: 'Park' }} />
        <Stack.Screen name="score" options={{ title: 'My Score' }} />
        <Stack.Screen name="visits/[id]/index" options={{ title: 'Visit' }} />
        <Stack.Screen name="visits/[id]/activity" options={{ title: 'Log activity' }} />
        <Stack.Screen name="visits/[id]/wildlife" options={{ title: 'Add sighting' }} />
        <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
        <Stack.Screen name="login" options={{ title: 'Sign in', presentation: 'modal' }} />
      </Stack>
    </AuthProvider>
  );
}
