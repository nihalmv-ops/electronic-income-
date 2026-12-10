import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CalendarCheck, Edit3, Trash2 } from 'lucide-react-native';
import { Button } from '../src/components/ui/Button';
import { Card, KpiCard } from '../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
  getAttendanceTone,
} from '../src/components/ui/Common';
import { DeleteConfirmModal } from '../src/components/ui/DeleteConfirmModal';
import { ModalSheet } from '../src/components/ui/ModalSheet';
import { TextInputField } from '../src/components/ui/TextInputField';
import { attendanceService } from '../src/services/attendanceService';
import { employeeService } from '../src/services/employeeService';
import { colors, radius } from '../src/theme/colors';
import type {
  AttendanceRecord,
  AttendanceReportResponse,
  AttendanceStatus,
  EmployeeListItem,
} from '../src/types/payroll.types';
import { formatDate, formatEnumLabel, toIsoDateInput, toMonthInput } from '../src/utils/formatters';

type MarkableStatus = Exclude<AttendanceStatus, 'leave'>;

export default function AttendanceScreen() {
  const [month, setMonth] = useState(toMonthInput());
  const [dateInput, setDateInput] = useState(toIsoDateInput());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [report, setReport] = useState<AttendanceReportResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Bulk mark state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkStatuses, setBulkStatuses] = useState<Record<string, MarkableStatus>>({});
  const [bulkSaving, setBulkSaving] = useState(false);

  // Correction modal
  const [editTarget, setEditTarget] = useState<AttendanceRecord | null>(null);
  const [editStatus, setEditStatus] = useState<MarkableStatus>('present');
  const [editOvertime, setEditOvertime] = useState('0');
  const [editReason, setEditReason] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const [list, rep, emps] = await Promise.all([
          attendanceService.list({ month, status: statusFilter }),
          attendanceService.getReports({ month }),
          employeeService.list(true),
        ]);
        setRecords(list.items);
        setReport(rep);
        setEmployees(emps);
        const initBulk: Record<string, MarkableStatus> = {};
        for (const e of emps) initBulk[e._id] = 'present';
        setBulkStatuses((prev) => ({ ...initBulk, ...prev }));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load attendance.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month, statusFilter]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleBulkSave = async () => {
    if (employees.length === 0) return;
    setBulkSaving(true);
    try {
      const res = await attendanceService.markBulk({
        date: dateInput,
        entries: employees.map((e) => ({
          employeeId: e._id,
          status: bulkStatuses[e._id] || 'present',
        })),
      });
      setBulkOpen(false);
      Alert.alert(
        'Attendance Marked',
        `Saved ${res.createdCount} record(s), skipped ${res.skippedCount} duplicate(s).`
      );
      await loadAll();
    } catch (err) {
      Alert.alert('Attendance Error', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleCorrection = async () => {
    if (!editTarget || !editReason.trim()) {
      Alert.alert('Reason Required', 'Please enter a reason for this attendance correction.');
      return;
    }
    setEditSaving(true);
    try {
      await attendanceService.correct(editTarget._id, {
        status: editStatus,
        overtimeHours: Number(editOvertime || 0),
        reason: editReason.trim(),
      });
      setEditTarget(null);
      await loadAll();
    } catch (err) {
      Alert.alert('Correction Error', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await attendanceService.delete(deleteTarget._id, force);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      Alert.alert('Delete Blocked', err instanceof Error ? err.message : 'Unable to delete.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={records}
        keyExtractor={(it) => it._id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadAll(true);
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <TextInputField
                  label="Month (YYYY-MM)"
                  value={month}
                  onChangeText={setMonth}
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <Button
                title="Mark Daily"
                icon={<CalendarCheck size={16} color={colors.accentText} />}
                onPress={() => setBulkOpen(true)}
                style={{ marginTop: 22 }}
              />
            </View>

            {report ? (
              <View style={styles.kpiGrid}>
                <KpiCard label="Present Days" value={String(report.summary.presentDays)} tone="success" />
                <KpiCard label="Absent Days" value={String(report.summary.absentDays)} tone="danger" />
                <KpiCard label="Eligible Paid" value={String(report.summary.eligiblePaidDays)} tone="yellow" />
                <KpiCard label="Overtime Hrs" value={String(report.summary.totalOvertimeHours)} tone="info" />
              </View>
            ) : null}

            <ChipFilter<string>
              options={[
                { value: 'all', label: 'All' },
                { value: 'present', label: 'Present' },
                { value: 'half_day', label: 'Half Day' },
                { value: 'paid_leave', label: 'Paid Leave' },
                { value: 'weekly_off', label: 'Weekly Off' },
                { value: 'absent', label: 'Absent' },
              ]}
              selected={statusFilter}
              onSelect={setStatusFilter}
            />

            {error ? <ErrorBanner message={error} onRetry={() => loadAll()} /> : null}
            {loading && records.length === 0 ? <LoadingState message="Loading attendance..." /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              title="No attendance logs"
              message="Tap Mark Daily to record staff attendance."
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const empName =
            typeof item.employeeId === 'object' ? item.employeeId.name : item.employeeId;
          const empCode =
            typeof item.employeeId === 'object' ? item.employeeId.employeeCode : '';
          return (
            <Card style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{empName}</Text>
                  <Text style={styles.meta}>
                    {empCode} • {formatDate(item.date)} • OT: {item.overtimeHours || 0}h
                  </Text>
                </View>
                <StatusBadge
                  label={formatEnumLabel(item.status)}
                  tone={getAttendanceTone(item.status)}
                />
              </View>
              <View style={styles.actions}>
                <Text style={styles.auditMeta}>
                  {item.auditHistory?.length > 1
                    ? `${item.auditHistory.length - 1} correction(s)`
                    : 'Original entry'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setEditTarget(item);
                      setEditStatus(
                        item.status === 'leave' ? 'paid_leave' : (item.status as MarkableStatus)
                      );
                      setEditOvertime(String(item.overtimeHours || 0));
                      setEditReason('');
                    }}
                    style={styles.iconBtn}
                  >
                    <Edit3 size={15} color={colors.accent} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setDeleteTarget(item)} style={styles.iconBtn}>
                    <Trash2 size={15} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            </Card>
          );
        }}
      />

      {/* Daily Bulk Entry Modal */}
      <ModalSheet
        visible={bulkOpen}
        title="Daily Attendance Entry"
        subtitle="Prevents duplicate records for same employee & date"
        onClose={() => setBulkOpen(false)}
        footer={<Button title="Submit Attendance" loading={bulkSaving} onPress={handleBulkSave} />}
      >
        <TextInputField
          label="Date (YYYY-MM-DD)"
          value={dateInput}
          onChangeText={setDateInput}
        />
        {employees.map((emp) => (
          <View key={emp._id} style={styles.bulkCard}>
            <Text style={styles.bulkName}>
              {emp.name} ({emp.employeeCode})
            </Text>
            <ChipFilter<MarkableStatus>
              options={[
                { value: 'present', label: 'Present' },
                { value: 'half_day', label: 'Half' },
                { value: 'paid_leave', label: 'Leave' },
                { value: 'weekly_off', label: 'Off' },
                { value: 'absent', label: 'Absent' },
              ]}
              selected={bulkStatuses[emp._id] || 'present'}
              onSelect={(st) => setBulkStatuses((prev) => ({ ...prev, [emp._id]: st }))}
            />
          </View>
        ))}
      </ModalSheet>

      {/* Correction Modal */}
      <ModalSheet
        visible={Boolean(editTarget)}
        title="Correct Attendance"
        subtitle="Audit reason is recorded permanently"
        onClose={() => setEditTarget(null)}
        footer={<Button title="Save Correction" loading={editSaving} onPress={handleCorrection} />}
      >
        <ChipFilter<MarkableStatus>
          options={[
            { value: 'present', label: 'Present' },
            { value: 'half_day', label: 'Half Day' },
            { value: 'paid_leave', label: 'Paid Leave' },
            { value: 'weekly_off', label: 'Weekly Off' },
            { value: 'absent', label: 'Absent' },
          ]}
          selected={editStatus}
          onSelect={setEditStatus}
        />
        <TextInputField
          label="Overtime Hours"
          value={editOvertime}
          onChangeText={setEditOvertime}
          keyboardType="numeric"
          containerStyle={{ marginTop: 10 }}
        />
        <TextInputField
          label="Audit Reason *"
          value={editReason}
          onChangeText={setEditReason}
          placeholder="Why is attendance corrected?"
        />
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title="Delete Attendance Entry?"
        description="Removes this attendance entry permanently."
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  listContent: { padding: 16, paddingBottom: 32, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '800', color: colors.text },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  auditMeta: { fontSize: 11, color: colors.textMuted },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkCard: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 10,
    gap: 6,
  },
  bulkName: { fontSize: 14, fontWeight: '800', color: colors.text },
});
