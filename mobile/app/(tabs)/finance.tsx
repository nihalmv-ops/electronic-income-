import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  FileBarChart2,
  Receipt,
  Wallet,
} from 'lucide-react-native';
import { Card, KpiCard } from '../../src/components/ui/Card';
import { ErrorBanner, LoadingState, SectionHeader } from '../../src/components/ui/Common';
import { expenseService } from '../../src/services/expenseService';
import { incomeService } from '../../src/services/incomeService';
import { colors, radius } from '../../src/theme/colors';
import type { ExpenseSummary } from '../../src/types/expense.types';
import type { IncomeSummary } from '../../src/types/income.types';
import { formatCurrency } from '../../src/utils/formatters';

export default function FinanceHubScreen() {
  const router = useRouter();
  const [income, setIncome] = useState<IncomeSummary | null>(null);
  const [expense, setExpense] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    setError(null);
    try {
      const [inc, exp] = await Promise.all([
        incomeService.getSummary(),
        expenseService.getSummary(),
      ]);
      setIncome(inc);
      setExpense(exp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load financial overview.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (loading && !income) {
    return (
      <View style={styles.container}>
        <LoadingState message="Loading financial snapshot..." />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load(true);
          }}
          tintColor={colors.accent}
        />
      }
    >
      {error ? <ErrorBanner message={error} onRetry={() => load()} /> : null}

      <SectionHeader
        title="Cashflow Snapshot"
        subtitle="Realized payments vs business expenses"
      />

      {income && expense ? (
        <View style={styles.kpiGrid}>
          <KpiCard
            label="Monthly Income"
            value={formatCurrency(income.monthlyIncome)}
            subtitle={`Today ${formatCurrency(income.todayIncome)}`}
            tone="success"
            icon={<ArrowUpRight size={16} color={colors.success} />}
          />
          <KpiCard
            label="Monthly Expenses"
            value={formatCurrency(expense.monthlyExpenses)}
            subtitle={`Today ${formatCurrency(expense.todayExpenses)}`}
            tone="danger"
            icon={<ArrowDownRight size={16} color={colors.danger} />}
          />
          <KpiCard
            label="Pending Receivables"
            value={formatCurrency(income.pendingCustomerPayments)}
            subtitle={`${income.pendingCustomerWorksCount} unpaid/partial works`}
            tone="yellow"
          />
          <KpiCard
            label="Total Received"
            value={formatCurrency(income.totalReceivedPayments)}
            subtitle={`${income.paymentCount} receipts`}
            tone="info"
          />
        </View>
      ) : null}

      <SectionHeader title="Finance Modules" subtitle="Manage cash, bills, payroll & reports" />

      <View style={{ gap: 10 }}>
        <TouchableOpacity onPress={() => router.push('/income')}>
          <Card highlighted style={styles.navCard}>
            <View style={[styles.iconBox, { backgroundColor: colors.successBg }]}>
              <ArrowUpRight size={20} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Income & Customer Payments</Text>
              <Text style={styles.navSub}>
                Record instalments, refunds, corrections & PDF receipts
              </Text>
            </View>
            <ChevronRight size={18} color={colors.accent} />
          </Card>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push('/expenses')}>
          <Card style={styles.navCard}>
            <View style={[styles.iconBox, { backgroundColor: colors.dangerBg }]}>
              <Receipt size={20} color={colors.danger} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Business Expenses</Text>
              <Text style={styles.navSub}>
                Categories, receipt camera/PDF upload, work reconciliation
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Card>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push('/salaries')}>
          <Card style={styles.navCard}>
            <View style={[styles.iconBox, { backgroundColor: colors.accentSoft }]}>
              <Wallet size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Salary Payments & Payroll</Text>
              <Text style={styles.navSub}>
                Generate monthly payroll, advances & salary receipts
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Card>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push('/reports')}>
          <Card style={styles.navCard}>
            <View style={[styles.iconBox, { backgroundColor: colors.infoBg }]}>
              <FileBarChart2 size={20} color={colors.info} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.navTitle}>Financial Reports & Exports</Text>
              <Text style={styles.navSub}>
                Monthly/Yearly P&L, IST filters, PDF & Excel exports
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Card>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  navSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
