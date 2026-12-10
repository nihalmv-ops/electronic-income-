import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Card, KpiCard } from '../../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
  getAttendanceTone,
  getWorkStatusTone,
} from '../../src/components/ui/Common';
import { employeeService } from '../../src/services/employeeService';
import { colors, radius } from '../../src/theme/colors';
import type { EmployeeProfileResponse } from '../../src/types/payroll.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../src/utils/formatters';

export default function EmployeeProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [profile, setProfile] = useState<EmployeeProfileResponse | null>(null);
  const [tab, setTab] = useState<'works' | 'attendance' | 'salary'>('works');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const res = await employeeService.getProfile(id);
        setProfile(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load profile.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !profile) {
    return (
      <View style={styles.container}>
        <LoadingState message="Loading employee profile..." />
      </View>
    );
  }

  const emp = profile?.employee;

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

      {emp && profile ? (
        <>
          <Card highlighted>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <View style={styles.badges}>
                  <StatusBadge label={emp.employeeCode} tone="yellow" />
                  <StatusBadge label={formatEnumLabel(emp.role)} tone="info" />
                  <StatusBadge
                    label={emp.isActive ? 'Active' : 'Inactive'}
                    tone={emp.isActive ? 'success' : 'neutral'}
                  />
                </View>
                <Text style={styles.name}>{emp.name}</Text>
                <Text style={styles.meta}>
                  {emp.phone} • {emp.salaryType === 'monthly' ? 'Monthly' : 'Daily'}:{' '}
                  {formatCurrency(emp.baseSalary)}
                </Text>
                <Text style={styles.meta}>Joined: {formatDate(emp.joiningDate)}</Text>
              </View>
            </View>
          </Card>

          <View style={styles.kpiGrid}>
            <KpiCard
              label="Earned Salary"
              value={formatCurrency(profile.salarySummary.totalEarnedSalary)}
              tone="neutral"
            />
            <KpiCard
              label="Salary Paid"
              value={formatCurrency(profile.salarySummary.totalPaidSalary)}
              tone="success"
            />
            <KpiCard
              label="Pending Salary"
              value={formatCurrency(profile.salarySummary.pendingSalary)}
              tone={profile.salarySummary.pendingSalary > 0 ? 'yellow' : 'success'}
            />
            <KpiCard
              label="Eligible Paid Days"
              value={String(profile.attendanceSummary.eligiblePaidDays)}
              subtitle={`${profile.workSummary.completedWorks}/${profile.workSummary.totalWorks} jobs done`}
              tone="info"
            />
          </View>

          <ChipFilter<'works' | 'attendance' | 'salary'>
            options={[
              { value: 'works', label: `Works (${profile.works.length})` },
              { value: 'attendance', label: `Attendance (${profile.attendanceHistory.length})` },
              { value: 'salary', label: `Payroll (${profile.paymentHistory.length})` },
            ]}
            selected={tab}
            onSelect={setTab}
          />

          {tab === 'works' ? (
            profile.works.length === 0 ? (
              <EmptyState title="No assigned jobs" />
            ) : (
              profile.works.map((w) => (
                <Card key={w._id} style={styles.itemCard}>
                  <TouchableOpacity onPress={() => router.push(`/work/${w._id}`)}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>{w.title}</Text>
                        <Text style={styles.meta}>
                          {w.workNumber} • {w.customerId?.name}
                        </Text>
                      </View>
                      <StatusBadge label={formatEnumLabel(w.status)} tone={getWorkStatusTone(w.status)} />
                    </View>
                  </TouchableOpacity>
                </Card>
              ))
            )
          ) : null}

          {tab === 'attendance' ? (
            profile.attendanceHistory.length === 0 ? (
              <EmptyState title="No attendance records" />
            ) : (
              profile.attendanceHistory.map((a) => (
                <Card key={a._id} style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={styles.itemTitle}>{formatDate(a.date)}</Text>
                      <Text style={styles.meta}>
                        OT: {a.overtimeHours || 0}h {a.notes ? `• ${a.notes}` : ''}
                      </Text>
                    </View>
                    <StatusBadge
                      label={formatEnumLabel(a.status)}
                      tone={getAttendanceTone(a.status)}
                    />
                  </View>
                </Card>
              ))
            )
          ) : null}

          {tab === 'salary' ? (
            profile.paymentHistory.length === 0 ? (
              <EmptyState title="No salary payments" />
            ) : (
              profile.paymentHistory.map((p) => (
                <Card key={p._id} style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={styles.itemTitle}>
                        {p.receiptNumber || p.paymentId} ({formatEnumLabel(p.paymentType)})
                      </Text>
                      <Text style={styles.meta}>
                        {formatDate(p.paymentDate)} • {formatEnumLabel(p.paymentMethod)}
                      </Text>
                    </View>
                    <Text style={styles.amt}>{formatCurrency(p.netAmount)}</Text>
                  </View>
                </Card>
              ))
            )
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
  name: { fontSize: 20, fontWeight: '900', color: colors.text },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  itemCard: { padding: 13 },
  itemTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  amt: { fontSize: 15, fontWeight: '900', color: colors.accent },
});
