import { Link } from 'expo-router';
import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Server, ShieldCheck } from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { ErrorBanner } from '../../src/components/ui/Common';
import { ServerConfigModal } from '../../src/components/ui/ServerConfigModal';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radius } from '../../src/theme/colors';

export default function LoginScreen() {
  const { login, adminExists, apiBaseUrl } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverModalOpen, setServerModalOpen] = useState(false);

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your admin email and password.');
      return;
    }
    setLoading(true);
    try {
      await login({ email: email.trim(), password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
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
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandBlock}>
            <Image
              source={require('../../assets/icon.png')}
              style={styles.logoImage}
              resizeMode="cover"
            />
            <Text style={styles.title}>VoltCare Admin</Text>
            <Text style={styles.subtitle}>
              Electrical Service & Profit Manager
            </Text>
          </View>

          <Card highlighted style={styles.card}>
            <View style={styles.cardHeader}>
              <ShieldCheck size={18} color={colors.accent} />
              <Text style={styles.cardTitle}>Admin Sign In</Text>
            </View>

            {error ? <ErrorBanner message={error} /> : null}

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
              placeholder="Enter password"
            />

            <View style={styles.forgotRow}>
              <Link href="/(auth)/forgot-password" asChild>
                <TouchableOpacity>
                  <Text style={styles.linkText}>Forgot password?</Text>
                </TouchableOpacity>
              </Link>
            </View>

            <Button
              title="Sign In to Dashboard"
              loading={loading}
              onPress={handleLogin}
            />

            <View style={styles.signupPrompt}>
              <Text style={styles.mutedText}>
                {!adminExists ? 'First time setup? ' : 'New user? '}
              </Text>
              <Link href="/(auth)/signup" asChild>
                <TouchableOpacity>
                  <Text style={styles.linkText}>Create Account (Sign Up)</Text>
                </TouchableOpacity>
              </Link>
            </View>
          </Card>

          <TouchableOpacity
            onPress={() => setServerModalOpen(true)}
            style={styles.serverChip}
          >
            <Server size={15} color={colors.accent} />
            <Text style={styles.serverChipText} numberOfLines={1}>
              Server: {apiBaseUrl || 'Not configured'} (Tap to change)
            </Text>
          </TouchableOpacity>

          <Text style={styles.footerNote}>
            Connected to shared Express + MongoDB backend with Expo SecureStore JWT protection.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>

      <ServerConfigModal
        visible={serverModalOpen}
        onClose={() => setServerModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoImage: {
    width: 84,
    height: 84,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
    marginBottom: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: colors.text,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
  },
  card: {
    padding: 18,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginBottom: 16,
  },
  linkText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  signupPrompt: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 14,
  },
  mutedText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  serverChip: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  serverChipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    maxWidth: '90%',
  },
  footerNote: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 14,
    lineHeight: 16,
  },
});
