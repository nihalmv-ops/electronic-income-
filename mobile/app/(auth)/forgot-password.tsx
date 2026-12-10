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
import { KeyRound } from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { ErrorBanner } from '../../src/components/ui/Common';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { authService } from '../../src/services/authService';
import { colors, radius } from '../../src/theme/colors';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRequest = async () => {
    setError(null);
    setInfoMessage(null);
    if (!email.trim()) {
      setError('Enter your admin email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.requestPasswordReset(email.trim());
      if (res.data.devResetToken) {
        setToken(res.data.devResetToken);
        setInfoMessage(
          `Reset token generated (expires in ${res.data.expiresInMinutes} min). Auto-filled below for dev setup.`
        );
      } else {
        setInfoMessage(res.message);
      }
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    if (!token.trim() || newPassword.length < 8) {
      setError('Enter reset token and new password (min 8 chars).');
      return;
    }
    setLoading(true);
    try {
      const msg = await authService.resetPassword({
        token: token.trim(),
        newPassword,
      });
      setInfoMessage(msg);
      setTimeout(() => router.replace('/(auth)/login'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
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
              <KeyRound size={20} color={colors.accent} />
              <Text style={styles.title}>Reset Admin Password</Text>
            </View>

            {error ? <ErrorBanner message={error} /> : null}
            {infoMessage ? (
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>{infoMessage}</Text>
              </View>
            ) : null}

            {step === 'request' ? (
              <>
                <TextInputField
                  label="Admin Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="admin@voltcare.com"
                />
                <Button title="Request Reset Token" loading={loading} onPress={handleRequest} />
              </>
            ) : (
              <>
                <TextInputField
                  label="Reset Token"
                  value={token}
                  onChangeText={setToken}
                  autoCapitalize="none"
                  placeholder="Paste reset token"
                />
                <TextInputField
                  label="New Password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  isPassword
                  placeholder="Minimum 8 characters"
                />
                <Button title="Update Password" loading={loading} onPress={handleReset} />
              </>
            )}

            <View style={styles.backRow}>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  title: { fontSize: 19, fontWeight: '800', color: colors.text },
  infoBox: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: 12,
  },
  infoText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  backRow: { alignItems: 'center', marginTop: 16 },
  link: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
