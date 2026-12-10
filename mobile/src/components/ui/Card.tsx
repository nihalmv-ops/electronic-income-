import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, radius } from '../../theme/colors';

export function Card({
  children,
  style,
  highlighted = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  highlighted?: boolean;
}) {
  return (
    <View style={[styles.card, highlighted && styles.highlighted, style]}>
      {children}
    </View>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  tone?: 'yellow' | 'success' | 'danger' | 'info' | 'neutral';
  icon?: React.ReactNode;
  style?: ViewStyle;
}

export function KpiCard({
  label,
  value,
  subtitle,
  tone = 'neutral',
  icon,
  style,
}: KpiCardProps) {
  const toneColor =
    tone === 'yellow'
      ? colors.accent
      : tone === 'success'
      ? colors.success
      : tone === 'danger'
      ? colors.danger
      : tone === 'info'
      ? colors.info
      : colors.text;

  const borderStyle =
    tone === 'yellow'
      ? { borderColor: colors.accentBorder }
      : tone === 'success'
      ? { borderColor: colors.successBorder }
      : tone === 'danger'
      ? { borderColor: colors.dangerBorder }
      : {};

  return (
    <View style={[styles.kpi, borderStyle, style]}>
      <View style={styles.kpiTop}>
        <Text style={styles.kpiLabel} numberOfLines={1}>
          {label}
        </Text>
        {icon}
      </View>
      <Text style={[styles.kpiValue, { color: toneColor }]} numberOfLines={1}>
        {value}
      </Text>
      {subtitle ? (
        <Text style={styles.kpiSub} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  highlighted: {
    borderColor: colors.accentBorder,
    backgroundColor: '#16150f',
  },
  kpi: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 6,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    flex: 1,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  kpiSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4,
  },
});
