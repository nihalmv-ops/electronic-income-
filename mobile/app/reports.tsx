import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Download } from 'lucide-react-native';
import { DualBarChart, ProfitBarList } from '../src/components/charts/IncomeExpenseChart';
import { Button } from '../src/components/ui/Button';
import { Card, KpiCard } from '../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  SectionHeader,
} from '../src/components/ui/Common';
import { reportService } from '../src/services/reportService';
import { colors, radius } from '../src/theme/colors';
import type { FinancialOverviewResponse, ReportDatePreset } from '../src/types/report.types';
import { formatCurrency, toMonthInput } from '../src/utils/formatters';

export default function ReportsScreen() {
  const [preset, setPreset] = useState<ReportDatePreset>('this_month');
  const [overview, setOverview] = useState<FinancialOverviewResponse | null>(null);
  const [section, setSection] = useState<'pnl' | 'pending' | 'salaries' | 'exports'>('pnl');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const res = await reportService.getOverview({ preset });
        setOverview(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load financial reports.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [preset]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const runExport = async (key: string, fn: () => Promise<string>) => {
    setExportingKey(key);
    try {
      await fn();
    } catch (err) {
      Alert.alert('Export Error', err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setExportingKey(null);
    }
  };

  if (loading && !overview) {
    return (
      <View style={styles.container}>
        <LoadingState message="Calculating IST financial reports..." />
      </View>
    );
  }

  const dash = overview?.dashboard;
  const activeMonth = overview?.filter.month || toMonthInput();
  const activeYear = overview?.filter.year || new Date().getFullYear();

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
      <SectionHeader
        title="Financial Reports"
        subtitle={`${overview?.filter.label || ''} (${overview?.timezone || 'Asia/Kolkata'})`}
      />

      <ChipFilter<ReportDatePreset>
        options={[
          { value: 'today', label: 'Today' },
          { value: 'this_week', label: 'This Week' },
          { value: 'this_month', label: 'This Month' },
          { value: 'previous_month', label: 'Prev Month' },
          { value: 'this_year', label: 'This Year' },
          { value: 'previous_year', label: 'Prev Year' },
        ]}
        selected={preset}
        onSelect={setPreset}
      />

      {error ? <ErrorBanner message={error} onRetry={() => load()} /> : null}

      {dash ? (
        <View style={styles.kpiGrid}>
          <KpiCard label="Income Received" value={formatCurrency(dash.totalIncomeReceived)} tone="success" />
          <KpiCard label="Operating Expenses" value={formatCurrency(dash.totalBusinessExpenses)} tone="danger" />
          <KpiCard label="Salary Expenses" value={formatCurrency(dash.employeeSalaryExpenses)} tone="info" />
          <KpiCard
            label="Net Profit"
            value={formatCurrency(dash.netProfit)}
            tone={dash.netProfit >= 0 ? 'yellow' : 'danger'}
          />
          <KpiCard
            label="Customer Pending"
            value={formatCurrency(dash.pendingCustomerPayments)}
            tone="yellow"
          />
          <KpiCard
            label="Salary Pending"
            value={formatCurrency(dash.pendingEmployeeSalaries)}
            tone="info"
          />
        </View>
      ) : null}

      <ChipFilter<'pnl' | 'pending' | 'salaries' | 'exports'>
        options={[
          { value: 'pnl', label: 'P&L & Charts' },
          { value: 'pending', label: 'Customer Dues' },
          { value: 'salaries', label: 'Staff Salaries' },
          { value: 'exports', label: 'PDF / Excel' },
        ]}
        selected={section}
        onSelect={setSection}
      />

      {section === 'pnl' && overview ? (
        <View style={{ gap: 12 }}>
          <Card highlighted>
            <SectionHeader title={`Monthly P&L (${overview.monthlyReport.month})`} />
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Received Income</Text>
              <Text style={[styles.lineVal, { color: colors.success }]}>
                {formatCurrency(overview.monthlyReport.profitAndLoss.income)}
              </Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Operating Expenses</Text>
              <Text style={[styles.lineVal, { color: colors.danger }]}>
                {formatCurrency(overview.monthlyReport.profitAndLoss.operatingExpenses)}
              </Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Employee Salaries Paid</Text>
              <Text style={[styles.lineVal, { color: colors.info }]}>
                {formatCurrency(overview.monthlyReport.profitAndLoss.salaryExpenses)}
              </Text>
            </View>
            <View style={[styles.lineRow, styles.totalLine]}>
              <Text style={styles.totalLbl}>Monthly Net Profit</Text>
              <Text
                style={[
                  styles.totalVal,
                  {
                    color:
                      overview.monthlyReport.profitAndLoss.netProfit >= 0
                        ? colors.accent
                        : colors.danger,
                  },
                ]}
              >
                {formatCurrency(overview.monthlyReport.profitAndLoss.netProfit)}
              </Text>
            </View>
          </Card>

          <Card>
            <SectionHeader title="Monthly Income vs Expenses" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <DualBarChart
                data={overview.charts.monthlyIncomeVsExpenses.map((m) => ({
                  label: m.label,
                  income: m.income,
                  expense: m.totalExpenses,
                }))}
              />
            </ScrollView>
          </Card>

          <Card>
            <SectionHeader title="Monthly Profit Trend" />
            <ProfitBarList
              data={overview.charts.monthlyProfitChart.map((m) => ({
                label: m.label,
                profit: m.profit,
              }))}
            />
          </Card>
        </View>
      ) : null}

      {section === 'pending' && overview ? (
        overview.customerPendingReport.items.length === 0 ? (
          <EmptyState title="No pending customer balances" />
        ) : (
          overview.customerPendingReport.items.map((item) => (
            <Card key={item.customerId} style={styles.listCard}>
              <View style={styles.lineRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{item.name}</Text>
                  <Text style={styles.itemSub}>
                    {item.phone} • {item.location} • {item.worksCount} works
                  </Text>
                  <Text style={styles.itemSub}>
                    Bill {formatCurrency(item.totalBill)} • Paid{' '}
                    {formatCurrency(item.totalPaymentsReceived)}
                  </Text>
                </View>
                <Text style={{ color: colors.danger, fontWeight: '900', fontSize: 15 }}>
                  {formatCurrency(item.pendingAmount)}
                </Text>
              </View>
            </Card>
          ))
        )
      ) : null}

      {section === 'salaries' && overview ? (
        overview.employeeSalaryReport.items.length === 0 ? (
          <EmptyState title="No salary records" />
        ) : (
          overview.employeeSalaryReport.items.map((emp) => (
            <Card key={emp.employeeId} style={styles.listCard}>
              <View style={styles.lineRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{emp.name}</Text>
                  <Text style={styles.itemSub}>
                    Earned {formatCurrency(emp.salaryEarned)} • Paid{' '}
                    {formatCurrency(emp.salaryPaid)}
                  </Text>
                </View>
                <Text style={{ color: colors.accent, fontWeight: '900', fontSize: 15 }}>
                  {formatCurrency(emp.pendingSalary)}
                </Text>
              </View>
            </Card>
          ))
        )
      ) : null}

      {section === 'exports' ? (
        <Card highlighted style={{ gap: 10 }}>
          <SectionHeader title="Download & Share Reports" subtitle="Authenticated PDF & Excel (.xlsx)" />
          <Button
            title={`Monthly PDF Report (${activeMonth})`}
            loading={exportingKey === 'mpdf'}
            icon={<Download size={16} color={colors.accentText} />}
            onPress={() => runExport('mpdf', () => reportService.exportMonthlyPdf(activeMonth))}
          />
          <Button
            title={`Yearly PDF Report (${activeYear})`}
            variant="outlineYellow"
            loading={exportingKey === 'ypdf'}
            icon={<Download size={16} color={colors.accent} />}
            onPress={() => runExport('ypdf', () => reportService.exportYearlyPdf(activeYear))}
          />
          <Button
            title="Income Excel (.xlsx)"
            variant="secondary"
            loading={exportingKey === 'ixlsx'}
            onPress={() => runExport('ixlsx', () => reportService.exportIncomeExcel({ preset }))}
          />
          <Button
            title="Expense Excel (.xlsx)"
            variant="secondary"
            loading={exportingKey === 'exlsx'}
            onPress={() => runExport('exlsx', () => reportService.exportExpenseExcel({ preset }))}
          />
          <Button
            title="Salary Excel (.xlsx)"
            variant="secondary"
            loading={exportingKey === 'sxlsx'}
            onPress={() => runExport('sxlsx', () => reportService.exportSalaryExcel({ preset }))}
          />
          <Button
            title="Customer Pending Excel (.xlsx)"
            variant="secondary"
            loading={exportingKey === 'cpxlsx'}
            onPress={() => runExport('cpxlsx', () => reportService.exportCustomerPendingExcel())}
          />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5, gap: 10 },
  lineLbl: { fontSize: 13, color: colors.textSecondary },
  lineVal: { fontSize: 14, fontWeight: '800', color: colors.text },
  totalLine: { marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  totalLbl: { fontSize: 14, fontWeight: '800', color: colors.text },
  totalVal: { fontSize: 17, fontWeight: '900' },
  listCard: { padding: 13 },
  itemTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  itemSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
