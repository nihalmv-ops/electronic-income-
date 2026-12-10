import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { UserPlus } from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { ErrorBanner } from '../../src/components/ui/Common';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { useAuth } from '../../src/context/AuthContext';
import { colors } from '../../src/theme/colors';

export default function SignupScreen() {
  const { signup, adminExists } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignup = async () => {
    setError(null);
    if (!name.trim() || !email.trim() || password.length < 8) {
      setError('Enter name, valid email, and a password of at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await signup({ name: name.trim(), email: email.trim(), password });
      router.replace('/(tabs)/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin signup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card highlighted style={styles.card}>
            <View style={styles.header}>
              <UserPlus size={20} color={colors.accent} />
              <Text style={styles.title}>Admin Account Setup</Text>
            </View>
            <Text style={styles.sub}>
              Single-business system: only one admin account is allowed.
            </Text>

            {adminExists ? (
              <ErrorBanner message="An admin account already exists. Please sign in on the login page." />
            ) : null}

            {error ? <ErrorBanner message={error} /> : null}

            <TextInputField
              label="Full Name"
              value={name}
              onChangeText={setName}
              placeholder="Business Owner Name"
            />
            <TextInputField
              label="Admin Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="admin@voltcare.com"
            />
            <TextInputField
              label="Password"
              value={password}
              onChangeText={setPassword}
              isPassword
              placeholder="Minimum 8 characters"
            />
            <TextInputField
              label="Confirm Password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              isPassword
              placeholder="Re-enter password"
            />

            <Button
              title="Create Admin & Enter"
              loading={loading}
              onPress={handleSignup}
              disabled={adminExists}
            />

            <View style={styles.backRow}>
              <Text style={styles.muted}>Already configured? </Text>
              <Link href="/(auth)/login" asChild>
                <TouchableOpacity>
                  <Text style={styles.link}>Back to Sign In</Text>
                </TouchableOpacity>
              </Link>
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  title: { fontSize: 19, fontWeight: '800', color: colors.text },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 16 },
  backRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 14 },
  muted: { color: colors.textSecondary, fontSize: 13 },
  link: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
