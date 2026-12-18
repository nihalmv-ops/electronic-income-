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
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from 'lucide-react-native';
import { DualBarChart, ProfitBarList } from '../../src/components/charts/IncomeExpenseChart';
import { Card, KpiCard } from '../../src/components/ui/Card';
import {
  ChipFilter,
  ErrorBanner,
  LoadingState,
  SectionHeader,
  StatusBadge,
  getWorkStatusTone,
} from '../../src/components/ui/Common';
import { useAuth } from '../../src/context/AuthContext';
import { attendanceService } from '../../src/services/attendanceService';
import { dashboardService } from '../../src/services/dashboardService';
import { employeeService } from '../../src/services/employeeService';
import { colors, radius } from '../../src/theme/colors';
import type { DashboardSummary } from '../../src/types/dashboard.types';
import {
  formatCurrency,
  formatDate,
  formatEnumLabel,
  toIsoDateInput,
} from '../../src/utils/formatters';

type ChartView = 'monthly' | 'yearly' | 'profit';
type ActivityTab = 'works' | 'payments' | 'expenses' | 'customers';

export default function DashboardScreen() {
  const { admin } = useAuth();
  const router = useRouter();
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [todayAttendance, setTodayAttendance] = useState<{
    present: number;
    half_day: number;
    leaveOrOff: number;
    absent: number;
    marked: number;
    activeStaff: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartView, setChartView] = useState<ChartView>('monthly');
  const [activityTab, setActivityTab] = useState<ActivityTab>('works');

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const todayStr = toIsoDateInput();
        const [data, attRes, emps] = await Promise.all([
          dashboardService.getSummary(selectedYear),
          attendanceService.list({ date: todayStr }).catch(() => null),
          employeeService.list(true).catch(() => null),
        ]);
        setSummary(data);
        if (attRes) {
          setTodayAttendance({
            present: attRes.counts.present,
            half_day: attRes.counts.half_day,
            leaveOrOff: attRes.counts.paid_leave + attRes.counts.weekly_off,
            absent: attRes.counts.absent,
            marked: attRes.counts.total,
            activeStaff: emps ? emps.length : attRes.counts.total,
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedYear]
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void loadDashboard(true);
  };

  if (loading && !summary) {
    return (
      <View style={styles.container}>
        <LoadingState message="Loading VoltCare dashboard..." />
      </View>
    );
  }

  const stats = summary?.stats;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.accent}
          colors={[colors.accent]}
        />
      }
    >
      {/* Welcome Header & Year Selector */}
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>Welcome back, {admin?.name || 'Admin'}</Text>
          <Text style={styles.subGreeting}>Live financial & job overview</Text>
        </View>
        <View style={styles.yearSwitch}>
          {[currentYear - 1, currentYear].map((yr) => (
            <TouchableOpacity
              key={yr}
              onPress={() => setSelectedYear(yr)}
              style={[styles.yearPill, selectedYear === yr && styles.yearPillActive]}
            >
              <Text style={[styles.yearText, selectedYear === yr && styles.yearTextActive]}>
                {yr}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => loadDashboard()} /> : null}

      {/* Quick Actions */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickActions}
      >
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/works')}
          style={[styles.quickBtn, { borderColor: colors.accentBorder, backgroundColor: colors.accentSoft }]}
        >
          <Zap size={18} color={colors.accent} />
          <Text style={[styles.quickLabel, { color: colors.accent }]}>Quick Job</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/attendance')} style={styles.quickBtn}>
          <CalendarCheck size={18} color={colors.accent} />
          <Text style={styles.quickLabel}>Attendance</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/(tabs)/customers')} style={styles.quickBtn}>
          <UserPlus size={18} color={colors.text} />
          <Text style={styles.quickLabel}>Customers</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/income')} style={styles.quickBtn}>
          <ArrowUpRight size={18} color={colors.success} />
          <Text style={styles.quickLabel}>Income</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/expenses')} style={styles.quickBtn}>
          <ArrowDownRight size={18} color={colors.danger} />
          <Text style={styles.quickLabel}>Expenses</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Net Profit Hero */}
      {stats ? (
        <Card highlighted style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroLabel}>Net Profit ({selectedYear})</Text>
              <Text
                style={[
                  styles.heroValue,
                  { color: stats.netProfit >= 0 ? colors.accent : colors.danger },
                ]}
              >
                {formatCurrency(stats.netProfit)}
              </Text>
            </View>
            <View style={styles.heroBadge}>
              <TrendingUp size={22} color={colors.accentText} />
            </View>
          </View>
          <View style={styles.heroRow}>
            <Text style={styles.heroMeta}>
              This Month Net:{' '}
              <Text style={{ color: stats.monthlyNetProfit >= 0 ? colors.success : colors.danger, fontWeight: '800' }}>
                {formatCurrency(stats.monthlyNetProfit)}
              </Text>
            </Text>
            <Text style={styles.heroMeta}>
              Completed: <Text style={{ color: colors.text, fontWeight: '800' }}>{stats.totalCompletedWorks}/{stats.totalWorks}</Text>
            </Text>
          </View>
        </Card>
      ) : null}

      {/* Financial KPIs Grid */}
      {stats ? (
        <View style={styles.kpiGrid}>
          <KpiCard
            label="Today's Income"
            value={formatCurrency(stats.todayIncome)}
            tone="success"
            icon={<ArrowUpRight size={16} color={colors.success} />}
          />
          <KpiCard
            label="Today's Expenses"
            value={formatCurrency(stats.todayExpenses)}
            tone="danger"
            icon={<ArrowDownRight size={16} color={colors.danger} />}
          />
          <KpiCard
            label="Monthly Income"
            value={formatCurrency(stats.monthlyIncome)}
            tone="yellow"
          />
          <KpiCard
            label="Monthly Expenses"
            value={formatCurrency(stats.monthlyExpenses + stats.monthlySalariesPaid)}
            subtitle={`Incl. salaries ${formatCurrency(stats.monthlySalariesPaid)}`}
            tone="danger"
          />
          <KpiCard
            label="Yearly Income"
            value={formatCurrency(stats.yearlyIncome)}
            tone="success"
          />
          <KpiCard
            label="Yearly Expenses"
            value={formatCurrency(stats.yearlyExpenses + stats.yearlySalariesPaid)}
            subtitle={`Incl. salaries ${formatCurrency(stats.yearlySalariesPaid)}`}
            tone="danger"
          />
          <KpiCard
            label="Customer Pending"
            value={formatCurrency(stats.pendingCustomerPayments)}
            subtitle={`${stats.pendingCustomerWorksCount} open bills`}
            tone="yellow"
            icon={<AlertCircle size={15} color={colors.accent} />}
          />
          <KpiCard
            label="Salary Pending"
            value={formatCurrency(stats.employeeSalaryPending)}
            subtitle={`${stats.pendingSalaryEmployeesCount} staff due`}
            tone="info"
            icon={<Wallet size={15} color={colors.info} />}
          />
        </View>
      ) : null}

      {/* Today's Staff Attendance Widget */}
      <TouchableOpacity onPress={() => router.push('/attendance')} activeOpacity={0.85}>
        <Card style={styles.attendanceCard}>
          <View style={styles.attHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <CalendarCheck size={18} color={colors.accent} />
              <View>
                <Text style={styles.attTitle}>Today&apos;s Staff Attendance</Text>
                <Text style={styles.attSub}>
                  {todayAttendance
                    ? `${todayAttendance.marked} / ${todayAttendance.activeStaff} active staff marked today`
                    : 'Tap to mark or view daily attendance'}
                </Text>
              </View>
            </View>
            <View style={styles.attBtn}>
              <Text style={styles.attBtnText}>Mark / View</Text>
              <ChevronRight size={14} color={colors.accentText} />
            </View>
          </View>

          {todayAttendance ? (
            <View style={styles.attGrid}>
              <View style={styles.attCell}>
                <Text style={[styles.attNum, { color: colors.success }]}>
                  {todayAttendance.present}
                </Text>
                <Text style={styles.attLbl}>Present</Text>
              </View>
              <View style={styles.attCell}>
                <Text style={[styles.attNum, { color: colors.accent }]}>
                  {todayAttendance.half_day}
                </Text>
                <Text style={styles.attLbl}>Half Day</Text>
              </View>
              <View style={styles.attCell}>
                <Text style={[styles.attNum, { color: colors.info }]}>
                  {todayAttendance.leaveOrOff}
                </Text>
                <Text style={styles.attLbl}>Leave/Off</Text>
              </View>
              <View style={styles.attCell}>
                <Text style={[styles.attNum, { color: colors.danger }]}>
                  {todayAttendance.absent}
                </Text>
                <Text style={styles.attLbl}>Absent</Text>
              </View>
            </View>
          ) : null}
        </Card>
      </TouchableOpacity>

      {/* Charts */}
      <Card style={styles.sectionCard}>
        <SectionHeader
          title="Financial Charts"
          subtitle={`${selectedYear} performance`}
        />
        <ChipFilter<ChartView>
          options={[
            { value: 'monthly', label: 'Monthly I vs E' },
            { value: 'yearly', label: 'Yearly I vs E' },
            { value: 'profit', label: 'Monthly Profit' },
          ]}
          selected={chartView}
          onSelect={setChartView}
        />

        <View style={{ marginTop: 10 }}>
          {chartView === 'monthly' && summary ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <DualBarChart
                data={summary.charts.monthly.map((m) => ({
                  label: m.monthLabel,
                  income: m.income,
                  expense: m.totalExpensesWithSalaries,
                }))}
              />
            </ScrollView>
          ) : null}

          {chartView === 'yearly' && summary ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <DualBarChart
                data={summary.charts.yearly.map((y) => ({
                  label: String(y.year),
                  income: y.income,
                  expense: y.totalExpensesWithSalaries,
                }))}
              />
            </ScrollView>
          ) : null}

          {chartView === 'profit' && summary ? (
            <ProfitBarList
              data={summary.charts.monthly.map((m) => ({
                label: m.monthLabel,
                profit: m.profit,
              }))}
            />
          ) : null}
        </View>
      </Card>

      {/* Recent Activity */}
      <Card style={styles.sectionCard}>
        <SectionHeader title="Recent Activity" subtitle="Latest records across modules" />
        <ChipFilter<ActivityTab>
          options={[
            { value: 'works', label: 'Works' },
            { value: 'payments', label: 'Payments' },
            { value: 'expenses', label: 'Expenses' },
            { value: 'customers', label: 'Customers' },
          ]}
          selected={activityTab}
          onSelect={setActivityTab}
        />

        <View style={styles.activityList}>
          {activityTab === 'works' &&
            summary?.recentActivity.works.map((w) => (
              <TouchableOpacity
                key={w._id}
                onPress={() => router.push(`/work/${w._id}`)}
                style={styles.activityItem}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {w.title}
                  </Text>
                  <Text style={styles.itemMeta}>
                    {w.workNumber} • {w.customerName}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.itemAmount}>{formatCurrency(w.totalAmount)}</Text>
                  <StatusBadge label={formatEnumLabel(w.status)} tone={getWorkStatusTone(w.status)} />
                </View>
              </TouchableOpacity>
            ))}

          {activityTab === 'payments' &&
            summary?.recentActivity.payments.map((p) => (
              <TouchableOpacity
                key={p._id}
                onPress={() => router.push('/income')}
                style={styles.activityItem}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{p.customerName}</Text>
                  <Text style={styles.itemMeta}>
                    {p.receiptNumber} • {formatEnumLabel(p.paymentMethod)} • {formatDate(p.paymentDate)}
                  </Text>
                </View>
                <Text style={[styles.itemAmount, { color: colors.success }]}>
                  +{formatCurrency(p.amount)}
                </Text>
              </TouchableOpacity>
            ))}

          {activityTab === 'expenses' &&
            summary?.recentActivity.expenses.map((e) => (
              <TouchableOpacity
                key={e._id}
                onPress={() => router.push('/expenses')}
                style={styles.activityItem}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{e.title}</Text>
                  <Text style={styles.itemMeta}>
                    {formatEnumLabel(e.category)} • {formatDate(e.expenseDate)}
                  </Text>
                </View>
                <Text style={[styles.itemAmount, { color: colors.danger }]}>
                  -{formatCurrency(e.amount)}
                </Text>
              </TouchableOpacity>
            ))}

          {activityTab === 'customers' &&
            summary?.recentActivity.customers.map((c) => (
              <TouchableOpacity
                key={c._id}
                onPress={() => router.push(`/customer/${c._id}`)}
                style={styles.activityItem}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{c.name}</Text>
                  <Text style={styles.itemMeta}>
                    {c.phone} • {c.address}
                  </Text>
                </View>
                <Users size={16} color={colors.accent} />
              </TouchableOpacity>
            ))}
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greeting: { fontSize: 20, fontWeight: '900', color: colors.text },
  subGreeting: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  yearSwitch: { flexDirection: 'row', gap: 6 },
  yearPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  yearPillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  yearText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  yearTextActive: { color: colors.accentText },
  quickActions: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    minWidth: 82,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 5,
  },
  quickLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },
  attendanceCard: { padding: 14 },
  attHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  attTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  attSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  attBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  attBtnText: { fontSize: 11, fontWeight: '800', color: colors.accentText },
  attGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  attCell: { flex: 1, alignItems: 'center' },
  attNum: { fontSize: 16, fontWeight: '900' },
  attLbl: { fontSize: 10, color: colors.textMuted, fontWeight: '700', marginTop: 2 },
  heroCard: { padding: 16 },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  heroValue: {
    fontSize: 28,
    fontWeight: '900',
    marginTop: 4,
    letterSpacing: -0.6,
  },
  heroBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  heroMeta: { fontSize: 12, color: colors.textSecondary },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  sectionCard: { padding: 14 },
  activityList: { marginTop: 8, gap: 8 },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
  },
  itemTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  itemMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  itemAmount: { color: colors.text, fontSize: 14, fontWeight: '800' },
});
