import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LogOut, Server, ShieldCheck } from 'lucide-react-native';
import { Button } from '../src/components/ui/Button';
import { Card } from '../src/components/ui/Card';
import { StatusBadge } from '../src/components/ui/Common';
import { ServerConfigModal } from '../src/components/ui/ServerConfigModal';
import { useAuth } from '../src/context/AuthContext';
import { colors } from '../src/theme/colors';
import { formatDateTime } from '../src/utils/formatters';

export default function SettingsScreen() {
  const { admin, apiBaseUrl, logout, refreshSession } = useAuth();
  const [serverModal, setServerModal] = useState(false);

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: () => void logout() },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card highlighted>
        <View style={styles.row}>
          <ShieldCheck size={22} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{admin?.name}</Text>
            <Text style={styles.sub}>{admin?.email}</Text>
          </View>
          <StatusBadge label="SecureStore JWT" tone="yellow" />
        </View>
        <Text style={styles.meta}>
          Account created: {formatDateTime(admin?.createdAt)}
          {'\n'}Last login: {formatDateTime(admin?.lastLoginAt)}
        </Text>
      </Card>

      <Card>
        <View style={styles.row}>
          <Server size={20} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Shared Backend API</Text>
            <Text style={styles.sub}>{apiBaseUrl}</Text>
          </View>
        </View>
        <View style={styles.actions}>
          <Button
            title="Configure Server URL"
            variant="outlineYellow"
            onPress={() => setServerModal(true)}
            style={{ flex: 1 }}
          />
          <Button
            title="Refresh Session"
            variant="secondary"
            onPress={() => void refreshSession()}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <Button
        title="Log Out Admin Session"
        variant="danger"
        icon={<LogOut size={16} color={colors.danger} />}
        onPress={handleLogout}
      />

      <ServerConfigModal visible={serverModal} onClose={() => setServerModal(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
});
