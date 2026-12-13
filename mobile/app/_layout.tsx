import { Redirect, Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { colors } from '../src/theme/colors';

function RootNavigationGuard() {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)/dashboard');
    }
  }, [isAuthenticated, isLoading, segments, router]);

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <Image
          source={require('../assets/icon.png')}
          style={styles.logoImage}
          resizeMode="cover"
        />
        <Text style={styles.brand}>VoltCare</Text>
        <Text style={styles.sub}>Electrical Service Manager</Text>
        <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 20 }} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.text, fontWeight: '800' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="customer/[id]" options={{ title: 'Customer Profile' }} />
      <Stack.Screen name="work/[id]" options={{ title: 'Work Details & Profit' }} />
      <Stack.Screen name="income" options={{ title: 'Income & Payments' }} />
      <Stack.Screen name="expenses" options={{ title: 'Business Expenses' }} />
      <Stack.Screen name="employees" options={{ title: 'Employees' }} />
      <Stack.Screen name="employee/[id]" options={{ title: 'Employee Profile' }} />
      <Stack.Screen name="attendance" options={{ title: 'Staff Attendance' }} />
      <Stack.Screen name="salaries" options={{ title: 'Salary & Payroll' }} />
      <Stack.Screen name="reports" options={{ title: 'Financial Reports' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <RootNavigationGuard />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoImage: {
    width: 82,
    height: 82,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
    marginBottom: 14,
  },
  brand: {
    fontSize: 26,
    fontWeight: '900',
    color: colors.text,
  },
  sub: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
  },
});
