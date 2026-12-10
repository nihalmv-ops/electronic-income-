import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Switch, Text, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { colors, radius } from '../../theme/colors';
import { Button } from './Button';

interface DeleteConfirmModalProps {
  visible: boolean;
  title: string;
  description: string;
  forceLabel?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (force: boolean) => void | Promise<void>;
}

export function DeleteConfirmModal({
  visible,
  title,
  description,
  forceLabel = 'Force delete linked records too',
  loading = false,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [force, setForce] = useState(false);

  useEffect(() => {
    if (!visible) setForce(false);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <View style={styles.iconRow}>
            <View style={styles.iconBadge}>
              <AlertTriangle size={22} color={colors.danger} />
            </View>
            <Text style={styles.title}>{title}</Text>
          </View>
          <Text style={styles.desc}>{description}</Text>

          <View style={styles.forceBox}>
            <Text style={styles.forceText}>{forceLabel}</Text>
            <Switch
              value={force}
              onValueChange={setForce}
              trackColor={{ false: colors.borderStrong, true: colors.danger }}
              thumbColor={colors.text}
            />
          </View>

          <View style={styles.actions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={onCancel}
              style={{ flex: 1 }}
              disabled={loading}
            />
            <Button
              title={force ? 'Force Delete' : 'Delete'}
              variant="danger"
              loading={loading}
              onPress={() => onConfirm(force)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    padding: 18,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  desc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
    marginBottom: 14,
  },
  forceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    gap: 8,
  },
  forceText: {
    flex: 1,
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
});
