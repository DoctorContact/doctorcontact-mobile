import React, { useCallback, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useAuth } from '../lib/auth-context';
import { getDashboardRouteForRole } from '../lib/auth-utils';
import { AppOpeningSplash } from '../components/AppOpeningSplash';

export default function IndexScreen() {
  const router = useRouter();
  const { user, loading, isAuthenticated } = useAuth();
  const hasNavigated = useRef(false);

  const handleFinish = useCallback(() => {
    if (hasNavigated.current) return;
    hasNavigated.current = true;

    if (!loading && isAuthenticated && user) {
      const destination = getDashboardRouteForRole(user.role);
      router.replace(destination as any);
    } else {
      router.replace('/(main)' as any);
    }
  }, [loading, isAuthenticated, user, router]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <AppOpeningSplash
        minDurationMs={2600}
        onFinish={handleFinish}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
});
