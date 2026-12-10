import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Calendar,
  MapPin,
  Plus,
  Trash2,
  TrendingUp,
  UserCheck,
} from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card, KpiCard } from '../../src/components/ui/Card';
import {
  ChipFilter,
  ErrorBanner,
  LoadingState,
  SectionHeader,
  StatusBadge,
  getPaymentStatusTone,
  getWorkStatusTone,
} from '../../src/components/ui/Common';
import { DeleteConfirmModal } from '../../src/components/ui/DeleteConfirmModal';
import { ModalSheet } from '../../src/components/ui/ModalSheet';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { employeeService } from '../../src/services/employeeService';
import { incomeService } from '../../src/services/incomeService';
import { workService } from '../../src/services/workService';
import { colors, radius } from '../../src/theme/colors';
import type { PaymentMethod } from '../../src/types/income.types';
import type { EmployeeListItem } from '../../src/types/payroll.types';
import type { WorkDetailResponse, WorkProfitSummary } from '../../src/types/work.types';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatEnumLabel,
  makeIdempotencyKey,
} from '../../src/utils/formatters';

export default function WorkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  const [profit, setProfit] = useState<WorkProfitSummary | null>(null);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Status update modal
  const [statusModal, setStatusModal] = useState(false);
  const [nextStatus, setNextStatus] = useState<
    'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
  >('in_progress');
  const [workingDays, setWorkingDays] = useState('1');
  const [statusNotes, setStatusNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Assign staff modal
  const [assignModal, setAssignModal] = useState(false);
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Collect payment modal
  const [payModal, setPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payNotes, setPayNotes] = useState('');
  const [paying, setPaying] = useState(false);

  // Delete modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const [d, p, empList] = await Promise.all([
          workService.getHistory(id),
          workService.getProfit(id),
          employeeService.list(true),
        ]);
        setDetail(d);
        setProfit(p.profit);
        setEmployees(empList);
        setWorkingDays(String(d.work.workingDays || 1));
        setSelectedEmpIds(d.work.assignedEmployeeIds.map((e) => e._id));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load work details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatusSave = async () => {
    if (!id) return;
    setUpdatingStatus(true);
    try {
      await workService.updateStatus(id, {
        status: nextStatus,
        workingDays: Number(workingDays || 1),
        notes: statusNotes || undefined,
      });
      setStatusModal(false);
      await loadAll();
    } catch (err) {
      Alert.alert('Status Error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAssignSave = async () => {
    if (!id) return;
    setAssigning(true);
    try {
      await workService.assignEmployees(id, {
        employeeIds: selectedEmpIds,
        notes: assignNotes || undefined,
      });
      setAssignModal(false);
      await loadAll();
    } catch (err) {
      Alert.alert('Assign Error', err instanceof Error ? err.message : 'Failed to assign staff.');
    } finally {
      setAssigning(false);
    }
  };

  const handleRecordPayment = async () => {
    if (!id || !detail) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive payment amount.');
      return;
    }
    setPaying(true);
    try {
      await incomeService.create({
        customerId: detail.work.customerId._id,
        workId: id,
        amount: amt,
        paymentMethod: payMethod,
        notes: payNotes || undefined,
        idempotencyKey: makeIdempotencyKey('work-pay'),
      });
      setPayModal(false);
      await loadAll();
    } catch (err) {
      Alert.alert('Payment Error', err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setPaying(false);
    }
  };

  const handleDelete = async (force: boolean) => {
    if (!id) return;
    setDeleting(true);
    try {
      await workService.delete(id, force);
      setDeleteOpen(false);
      router.back();
    } catch (err) {
      Alert.alert('Delete Blocked', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !detail) {
    return (
      <View style={styles.container}>
        <LoadingState message="Loading work profit & details..." />
      </View>
    );
  }

  const w = detail?.work;
  const payments = detail?.payments || [];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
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
    >
      {error ? <ErrorBanner message={error} onRetry={() => loadAll()} /> : null}

      {w ? (
        <>
          <Card highlighted>
            <View style={styles.badgeRow}>
              <StatusBadge label={w.workNumber} tone="yellow" />
              <StatusBadge label={formatEnumLabel(w.status)} tone={getWorkStatusTone(w.status)} />
              <StatusBadge
                label={formatEnumLabel(w.paymentStatus)}
                tone={getPaymentStatusTone(w.paymentStatus)}
              />
            </View>
            <Text style={styles.title}>{w.title}</Text>
            {w.description ? <Text style={styles.desc}>{w.description}</Text> : null}
            <TouchableOpacity onPress={() => router.push(`/customer/${w.customerId._id}`)}>
              <Text style={styles.custLink}>
                Client: {w.customerId.name} ({w.customerId.phone}) →
              </Text>
            </TouchableOpacity>
            <View style={styles.metaLine}>
              <MapPin size={14} color={colors.accent} />
              <Text style={styles.metaText}>{w.locationAddress}</Text>
            </View>
            <View style={styles.metaLine}>
              <Calendar size={14} color={colors.accent} />
              <Text style={styles.metaText}>
                Reg: {formatDate(w.registrationDate)} • Done: {formatDate(w.completedDate)} •{' '}
                {w.workingDays} day(s)
              </Text>
            </View>

            <View style={styles.btnRow}>
              <Button
                title="Update Status"
                compact
                variant="outlineYellow"
                onPress={() => {
                  setNextStatus(
                    w.status === 'pending' ? 'in_progress' : (w.status as typeof nextStatus)
                  );
                  setStatusModal(true);
                }}
                style={{ flex: 1 }}
              />
              <Button
                title="Assign Staff"
                compact
                variant="secondary"
                onPress={() => setAssignModal(true)}
                style={{ flex: 1 }}
              />
              <Button
                title="Collect Pay"
                compact
                onPress={() => {
                  setPayAmount(w.balanceAmount > 0 ? String(w.balanceAmount) : '');
                  setPayModal(true);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>

          {/* Work Profit Calculation */}
          {profit ? (
            <Card highlighted style={styles.sectionCard}>
              <SectionHeader
                title="Work Profit Calculation"
                subtitle="Reconciles materials, linked expenses & staff costs"
                right={<TrendingUp size={18} color={colors.accent} />}
              />
              <View style={styles.kpiGrid}>
                <KpiCard
                  label="Total Customer Bill"
                  value={formatCurrency(profit.totalCustomerBill)}
                  tone="neutral"
                />
                <KpiCard
                  label="Cash Received"
                  value={formatCurrency(profit.cashReceived)}
                  tone="success"
                />
                <KpiCard
                  label="Direct Job Cost"
                  value={formatCurrency(profit.reconciledDirectCost)}
                  subtitle={`Mat: ${formatCurrency(profit.effectiveMaterialCost)}`}
                  tone="danger"
                />
                <KpiCard
                  label="Realized Profit"
                  value={formatCurrency(profit.realizedProfit)}
                  subtitle={`Billed margin ${profit.billedMarginPercent.toFixed(1)}%`}
                  tone={profit.realizedProfit >= 0 ? 'yellow' : 'danger'}
                />
                <KpiCard
                  label="Est. Staff Cost"
                  value={formatCurrency(profit.estimatedStaffCost)}
                  tone="info"
                />
                <KpiCard
                  label="Net After Staff"
                  value={formatCurrency(profit.realizedProfitAfterStaff)}
                  tone={profit.realizedProfitAfterStaff >= 0 ? 'success' : 'danger'}
                />
              </View>
            </Card>
          ) : null}

          {/* Charges & Materials */}
          <Card style={styles.sectionCard}>
            <SectionHeader title="Billing & Materials" />
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Materials Charge ({w.materials.length} items)</Text>
              <Text style={styles.lineVal}>{formatCurrency(w.materialCustomerCharge)}</Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Labour Charge</Text>
              <Text style={styles.lineVal}>{formatCurrency(w.laborCharge)}</Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Other Charges</Text>
              <Text style={styles.lineVal}>{formatCurrency(w.otherCharges)}</Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={styles.lineLbl}>Discount</Text>
              <Text style={styles.lineVal}>-{formatCurrency(w.discount)}</Text>
            </View>
            <View style={[styles.lineRow, styles.totalLine]}>
              <Text style={[styles.lineLbl, { color: colors.text, fontWeight: '800' }]}>
                Outstanding Balance
              </Text>
              <Text
                style={[
                  styles.lineVal,
                  { color: w.balanceAmount > 0 ? colors.danger : colors.success },
                ]}
              >
                {formatCurrency(w.balanceAmount)}
              </Text>
            </View>

            {w.materials.map((m, idx) => (
              <View key={m._id || idx} style={styles.matItem}>
                <Text style={styles.matName}>
                  {m.name} × {m.quantity}
                </Text>
                <Text style={styles.matPrice}>
                  Cost {formatCurrency(m.totalCost ?? m.quantity * m.unitCost)} • Charge{' '}
                  {formatCurrency(m.customerCharge)}
                </Text>
              </View>
            ))}
          </Card>

          {/* Assigned Staff */}
          <Card style={styles.sectionCard}>
            <SectionHeader
              title={`Assigned Technicians (${w.assignedEmployeeIds.length})`}
              right={<UserCheck size={16} color={colors.accent} />}
            />
            {w.assignedEmployeeIds.length === 0 ? (
              <Text style={styles.muted}>No employees currently assigned.</Text>
            ) : (
              w.assignedEmployeeIds.map((emp) => (
                <TouchableOpacity
                  key={emp._id}
                  onPress={() => router.push(`/employee/${emp._id}`)}
                  style={styles.subItem}
                >
                  <Text style={styles.subTitle}>{emp.name}</Text>
                  <Text style={styles.subMeta}>
                    {emp.employeeCode} • {formatEnumLabel(emp.role)}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </Card>

          {/* Payments */}
          <Card style={styles.sectionCard}>
            <SectionHeader
              title={`Payments (${payments.length})`}
              right={
                <Button
                  title="+ Payment"
                  compact
                  variant="outlineYellow"
                  onPress={() => {
                    setPayAmount(w.balanceAmount > 0 ? String(w.balanceAmount) : '');
                    setPayModal(true);
                  }}
                />
              }
            />
            {payments.length === 0 ? (
              <Text style={styles.muted}>No payments recorded yet for this work.</Text>
            ) : (
              payments.map((p) => (
                <View key={p._id} style={styles.subItem}>
                  <View style={styles.lineRow}>
                    <View>
                      <Text style={styles.subTitle}>{p.receiptNumber}</Text>
                      <Text style={styles.subMeta}>
                        {formatDateTime(p.paymentDate)} • {formatEnumLabel(p.paymentMethod)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.success, fontWeight: '800', fontSize: 15 }}>
                      +{formatCurrency(p.amount)}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </Card>

          <Button
            title="Delete Repair Work"
            variant="danger"
            icon={<Trash2 size={16} color={colors.danger} />}
            onPress={() => setDeleteOpen(true)}
          />
        </>
      ) : null}

      {/* Update Status Modal */}
      <ModalSheet
        visible={statusModal}
        title="Update Work Status"
        onClose={() => setStatusModal(false)}
        footer={<Button title="Save Status" loading={updatingStatus} onPress={handleStatusSave} />}
      >
        <ChipFilter<'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'>
          options={[
            { value: 'new', label: 'New' },
            { value: 'assigned', label: 'Assigned' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
          selected={nextStatus}
          onSelect={setNextStatus}
        />
        <TextInputField
          label="Working Days"
          value={workingDays}
          onChangeText={setWorkingDays}
          keyboardType="numeric"
          containerStyle={{ marginTop: 12 }}
        />
        <TextInputField
          label="Notes"
          value={statusNotes}
          onChangeText={setStatusNotes}
          multiline
          placeholder="Optional completion or progress note"
        />
      </ModalSheet>

      {/* Assign Staff Modal */}
      <ModalSheet
        visible={assignModal}
        title="Assign Technicians"
        onClose={() => setAssignModal(false)}
        footer={<Button title="Update Assignments" loading={assigning} onPress={handleAssignSave} />}
      >
        <View style={styles.empWrap}>
          {employees.map((emp) => {
            const active = selectedEmpIds.includes(emp._id);
            return (
              <TouchableOpacity
                key={emp._id}
                onPress={() =>
                  setSelectedEmpIds((prev) =>
                    active ? prev.filter((x) => x !== emp._id) : [...prev, emp._id]
                  )
                }
                style={[styles.empChip, active && styles.empChipActive]}
              >
                <Text style={[styles.empChipText, active && styles.empChipTextActive]}>
                  {emp.name} ({formatEnumLabel(emp.role)})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TextInputField
          label="Assignment Note"
          value={assignNotes}
          onChangeText={setAssignNotes}
          containerStyle={{ marginTop: 12 }}
        />
      </ModalSheet>

      {/* Collect Payment Modal */}
      <ModalSheet
        visible={payModal}
        title="Collect Payment"
        subtitle={w?.title}
        onClose={() => setPayModal(false)}
        footer={<Button title="Record Payment" loading={paying} onPress={handleRecordPayment} />}
      >
        <TextInputField
          label="Amount (₹) *"
          value={payAmount}
          onChangeText={setPayAmount}
          keyboardType="numeric"
        />
        <ChipFilter<PaymentMethod>
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'upi', label: 'UPI' },
            { value: 'bank_transfer', label: 'Bank' },
            { value: 'card', label: 'Card' },
          ]}
          selected={payMethod}
          onSelect={setPayMethod}
        />
        <TextInputField
          label="Notes"
          value={payNotes}
          onChangeText={setPayNotes}
          containerStyle={{ marginTop: 10 }}
        />
      </ModalSheet>

      <DeleteConfirmModal
        visible={deleteOpen}
        title={`Delete ${w?.workNumber || 'Work'}?`}
        description="Removes this work record permanently."
        forceLabel="Force delete linked payments & expenses"
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 },
  title: { fontSize: 20, fontWeight: '900', color: colors.text },
  desc: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  custLink: { fontSize: 13, color: colors.accent, fontWeight: '700', marginTop: 8 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  metaText: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  sectionCard: { padding: 14 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  lineLbl: { fontSize: 13, color: colors.textSecondary },
  lineVal: { fontSize: 13, fontWeight: '800', color: colors.text },
  totalLine: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  matItem: {
    marginTop: 8,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    padding: 9,
    borderWidth: 1,
    borderColor: colors.border,
  },
  matName: { fontSize: 13, fontWeight: '700', color: colors.text },
  matPrice: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  subItem: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 8,
  },
  subTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  subMeta: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  muted: { fontSize: 12, color: colors.textMuted },
  empWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  empChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  empChipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  empChipTextActive: { color: colors.accentText },
});
