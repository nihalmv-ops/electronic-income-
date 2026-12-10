import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../../theme/colors';
import { formatCurrency } from '../../utils/formatters';

export interface DualBarPoint {
  label: string;
  income: number;
  expense: number;
}

export function DualBarChart({
  data,
  height = 170,
  incomeLabel = 'Income',
  expenseLabel = 'Expenses',
}: {
  data: DualBarPoint[];
  height?: number;
  incomeLabel?: string;
  expenseLabel?: string;
}) {
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.income || 0, d.expense || 0))
  );
  const width = Math.max(300, data.length * 46);
  const chartHeight = height - 28;
  const barWidth = 12;
  const groupWidth = width / Math.max(1, data.length);

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <Text style={styles.legendText}>{incomeLabel}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.danger }]} />
          <Text style={styles.legendText}>{expenseLabel}</Text>
        </View>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line
          x1={0}
          y1={chartHeight}
          x2={width}
          y2={chartHeight}
          stroke={colors.borderStrong}
          strokeWidth={1}
        />
        <Line
          x1={0}
          y1={chartHeight * 0.5}
          x2={width}
          y2={chartHeight * 0.5}
          stroke={colors.border}
          strokeDasharray="4,4"
          strokeWidth={1}
        />

        {data.map((point, idx) => {
          const cx = idx * groupWidth + groupWidth / 2;
          const incH = Math.max(2, ((point.income || 0) / maxVal) * (chartHeight - 12));
          const expH = Math.max(2, ((point.expense || 0) / maxVal) * (chartHeight - 12));

          return (
            <React.Fragment key={`${point.label}-${idx}`}>
              <Rect
                x={cx - barWidth - 1.5}
                y={chartHeight - incH}
                width={barWidth}
                height={incH}
                rx={3}
                fill={colors.accent}
              />
              <Rect
                x={cx + 1.5}
                y={chartHeight - expH}
                width={barWidth}
                height={expH}
                rx={3}
                fill={colors.danger}
              />
              <SvgText
                x={cx}
                y={height - 8}
                fill={colors.textSecondary}
                fontSize={10}
                fontWeight="600"
                textAnchor="middle"
              >
                {point.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

export function ProfitBarList({
  data,
}: {
  data: Array<{ label: string; profit: number }>;
}) {
  const maxAbs = Math.max(1, ...data.map((d) => Math.abs(d.profit || 0)));

  return (
    <View style={{ gap: 8 }}>
      {data.map((item, idx) => {
        const pct = Math.min(100, (Math.abs(item.profit || 0) / maxAbs) * 100);
        const positive = item.profit >= 0;
        return (
          <View key={`${item.label}-${idx}`} style={styles.profitRow}>
            <Text style={styles.profitLabel}>{item.label}</Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.max(4, pct)}%`,
                    backgroundColor: positive ? colors.success : colors.danger,
                  },
                ]}
              />
            </View>
            <Text
              style={[
                styles.profitVal,
                { color: positive ? colors.success : colors.danger },
              ]}
            >
              {formatCurrency(item.profit)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  profitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profitLabel: {
    width: 36,
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  profitVal: {
    width: 82,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '700',
  },
});
