import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Server } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { getDefaultApiBaseUrl, tokenStorage } from '../../services/tokenStorage';
import { colors, radius } from '../../theme/colors';
import { Button } from './Button';
import { ModalSheet } from './ModalSheet';
import { TextInputField } from './TextInputField';

export function ServerConfigModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { apiBaseUrl, updateApiBaseUrl } = useAuth();
  const [url, setUrl] = useState(apiBaseUrl || getDefaultApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (visible) {
      setUrl(apiBaseUrl || getDefaultApiBaseUrl());
      setStatusMessage(null);
    }
  }, [visible, apiBaseUrl]);

  const handleSaveAndTest = async () => {
    setTesting(true);
    setStatusMessage(null);
    try {
      const saved = await updateApiBaseUrl(url);
      setUrl(saved);
      const health = await authService.checkHealth();
      setStatusMessage({
        ok: true,
        text: `Connected (${health.status} • DB: ${health.database?.state || 'ok'})`,
      });
    } catch (error) {
      setStatusMessage({
        ok: false,
        text: error instanceof Error ? error.message : 'Unable to connect to backend.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleReset = async () => {
    const def = await tokenStorage.resetApiBaseUrl();
    setUrl(def);
    await updateApiBaseUrl(def);
    setStatusMessage(null);
  };

  return (
    <ModalSheet
      visible={visible}
      title="Backend Server URL"
      subtitle="Connect mobile app to your Express + MongoDB backend"
      onClose={onClose}
    >
      <View style={styles.tipBox}>
        <Server size={16} color={colors.accent} />
        <Text style={styles.tipText}>
          Production (Render): https://YOUR-BACKEND-DOMAIN/api{'\n'}
          Local Emulator: http://10.0.2.2:5000/api
        </Text>
      </View>

      <TextInputField
        label="API Base URL"
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://YOUR-BACKEND-DOMAIN/api"
      />

      {statusMessage ? (
        <View
          style={[
            styles.statusBox,
            statusMessage.ok ? styles.statusOk : styles.statusErr,
          ]}
        >
          <Text
            style={[
              styles.statusText,
              { color: statusMessage.ok ? colors.success : colors.danger },
            ]}
          >
            {statusMessage.text}
          </Text>
        </View>
      ) : null}

      <View style={styles.btnRow}>
        <Button
          title="Reset Default"
          variant="secondary"
          onPress={handleReset}
          style={{ flex: 1 }}
        />
        <Button
          title="Save & Test"
          loading={testing}
          onPress={handleSaveAndTest}
          style={{ flex: 1 }}
        />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  tipBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14,
  },
  tipText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
  statusBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    marginBottom: 12,
  },
  statusOk: {
    backgroundColor: colors.successBg,
    borderColor: colors.successBorder,
  },
  statusErr: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
