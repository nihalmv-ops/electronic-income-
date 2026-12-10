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
import { Calculator, Plus, Share2, Trash2 } from 'lucide-react-native';
import { Button } from '../src/components/ui/Button';
import { Card, KpiCard } from '../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
  getPaymentStatusTone,
} from '../src/components/ui/Common';
import { DeleteConfirmModal } from '../src/components/ui/DeleteConfirmModal';
import { ModalSheet } from '../src/components/ui/ModalSheet';
import { TextInputField } from '../src/components/ui/TextInputField';
import { employeeService } from '../src/services/employeeService';
import { salaryService } from '../src/services/salaryService';
import { colors, radius } from '../src/theme/colors';
import type {
  EmployeeListItem,
  PaymentMethod,
  SalaryCalculationPreview,
  SalaryPaymentItem,
  SalaryPaymentType,
  SalaryRecordItem,
  SalaryReportsResponse,
} from '../src/types/payroll.types';
import {
  formatCurrency,
  formatDate,
  formatEnumLabel,
  makeIdempotencyKey,
  toIsoDateInput,
  toMonthInput,
} from '../src/utils/formatters';

export default function SalariesScreen() {
  const [month, setMonth] = useState(toMonthInput());
  const [tab, setTab] = useState<'records' | 'payments'>('records');
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [records, setRecords] = useState<SalaryRecordItem[]>([]);
  const [payments, setPayments] = useState<SalaryPaymentItem[]>([]);
  const [report, setReport] = useState<SalaryReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Calculate & Generate Modal
  const [calcOpen, setCalcOpen] = useState(false);
  const [calcEmpId, setCalcEmpId] = useState('');
  const [calcBonus, setCalcBonus] = useState('0');
  const [calcPenalty, setCalcPenalty] = useState('0');
  const [preview, setPreview] = useState<SalaryCalculationPreview | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Payment / Advance Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payEmpId, setPayEmpId] = useState('');
  const [payRecordId, setPayRecordId] = useState<string | undefined>(undefined);
  const [payType, setPayType] = useState<SalaryPaymentType>('salary');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payDate, setPayDate] = useState(toIsoDateInput());
  const [payNotes, setPayNotes] = useState('');
  const [paying, setPaying] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'record' | 'payment';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const yearNum = Number(month.split('-')[0]) || new Date().getFullYear();
        const [emps, recs, pays, rep] = await Promise.all([
          employeeService.list(true),
          salaryService.listRecords({ month }),
          salaryService.listPayments({ month }),
          salaryService.getReports({ year: yearNum, month }),
        ]);
        setEmployees(emps);
        setRecords(recs.items);
        setPayments(pays.items);
        setReport(rep);
        if (emps[0]) {
          if (!calcEmpId) setCalcEmpId(emps[0]._id);
          if (!payEmpId) setPayEmpId(emps[0]._id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load payroll.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month, calcEmpId, payEmpId]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCalculate = async () => {
    if (!calcEmpId) return;
    setCalculating(true);
    try {
      const calc = await salaryService.calculate({
        employeeId: calcEmpId,
        salaryMonth: month,
        bonusAdjustment: Number(calcBonus || 0),
        penaltyDeduction: Number(calcPenalty || 0),
      });
      setPreview(calc);
    } catch (err) {
      Alert.alert('Calc Error', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setCalculating(false);
    }
  };

  const handleGenerate = async () => {
    if (!calcEmpId) return;
    setGenerating(true);
    try {
      await salaryService.generate({
        employeeId: calcEmpId,
        salaryMonth: month,
        bonusAdjustment: Number(calcBonus || 0),
        penaltyDeduction: Number(calcPenalty || 0),
      });
      setCalcOpen(false);
      setPreview(null);
      await loadAll();
    } catch (err) {
      Alert.alert('Generate Error', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRecordPayment = async () => {
    const amt = Number(payAmount);
    if (!payEmpId || !amt || amt <= 0) {
      Alert.alert('Invalid Payment', 'Select employee and positive amount.');
      return;
    }
    setPaying(true);
    try {
      await salaryService.recordPayment({
        employeeId: payEmpId,
        salaryRecordId: payRecordId,
        paymentMonth: month,
        paymentType: payType,
        baseAmount: amt,
        paymentDate: payDate,
        paymentMethod: payMethod,
        notes: payNotes || undefined,
        idempotencyKey: makeIdempotencyKey('sal'),
      });
      setPayOpen(false);
      setPayRecordId(undefined);
      setPayAmount('');
      setPayNotes('');
      await loadAll();
    } catch (err) {
      Alert.alert('Payment Error', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setPaying(false);
    }
  };

  const handleDelete = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'record') {
        await salaryService.deleteRecord(deleteTarget.id, force);
      } else {
        await salaryService.deletePayment(deleteTarget.id, force);
      }
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      Alert.alert('Delete Blocked', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setDeleting(false);
    }
  };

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
      <TextInputField label="Payroll Month (YYYY-MM)" value={month} onChangeText={setMonth} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button
          title="Calc & Generate"
          icon={<Calculator size={16} color={colors.accentText} />}
          onPress={() => setCalcOpen(true)}
          style={{ flex: 1 }}
        />
        <Button
          title="Pay / Advance"
          variant="outlineYellow"
          icon={<Plus size={16} color={colors.accent} />}
          onPress={() => {
            setPayRecordId(undefined);
            setPayType('salary');
            setPayOpen(true);
          }}
          style={{ flex: 1 }}
        />
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => loadAll()} /> : null}
      {loading && !report ? <LoadingState message="Loading payroll..." /> : null}

      {report ? (
        <View style={styles.kpiGrid}>
          <KpiCard label="Total Earned" value={formatCurrency(report.summary.totalEarned)} tone="neutral" />
          <KpiCard label="Total Paid" value={formatCurrency(report.summary.totalPaid)} tone="success" />
          <KpiCard label="Advances" value={formatCurrency(report.summary.totalAdvances)} tone="info" />
          <KpiCard label="Outstanding" value={formatCurrency(report.summary.totalOutstanding)} tone="yellow" />
        </View>
      ) : null}

      <ChipFilter<'records' | 'payments'>
        options={[
          { value: 'records', label: `Salary Sheets (${records.length})` },
          { value: 'payments', label: `Payout Vouchers (${payments.length})` },
        ]}
        selected={tab}
        onSelect={setTab}
      />

      {tab === 'records' ? (
        records.length === 0 ? (
          <EmptyState
            title="No salary sheets generated"
            message="Tap Calc & Generate to compute monthly salaries from attendance."
          />
        ) : (
          records.map((r) => {
            const empObj = typeof r.employeeId === 'object' ? r.employeeId : null;
            return (
              <Card key={r._id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.badges}>
                      <StatusBadge label={r.salaryId} tone="yellow" />
                      <StatusBadge label={formatEnumLabel(r.status)} tone={getPaymentStatusTone(r.status)} />
                    </View>
                    <Text style={styles.title}>{empObj?.name || 'Employee'}</Text>
                    <Text style={styles.meta}>
                      Earned: {formatCurrency(r.earnedSalary)} • Paid: {formatCurrency(r.paidAmount)} • Due:{' '}
                      {formatCurrency(r.pendingAmount)}
                    </Text>
                    <Text style={styles.meta}>
                      Present {r.attendanceBreakdown.presentDays}d • Eligible{' '}
                      {r.attendanceBreakdown.eligiblePaidDays}d
                    </Text>
                  </View>
                </View>
                <View style={styles.actions}>
                  {r.pendingAmount > 0 && empObj ? (
                    <Button
                      title="Pay Pending"
                      compact
                      variant="outlineYellow"
                      onPress={() => {
                        setPayEmpId(empObj._id);
                        setPayRecordId(r._id);
                        setPayType(r.paidAmount > 0 ? 'partial' : 'salary');
                        setPayAmount(String(r.pendingAmount));
                        setPayOpen(true);
                      }}
                    />
                  ) : null}
                  <TouchableOpacity
                    onPress={() =>
                      setDeleteTarget({ kind: 'record', id: r._id, label: r.salaryId })
                    }
                    style={styles.iconBtn}
                  >
                    <Trash2 size={15} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </Card>
            );
          })
        )
      ) : payments.length === 0 ? (
        <EmptyState title="No salary payments yet" />
      ) : (
        payments.map((p) => {
          const empObj = typeof p.employeeId === 'object' ? p.employeeId : null;
          return (
            <Card key={p._id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <View style={styles.badges}>
                    <StatusBadge label={p.receiptNumber || p.paymentId} tone="yellow" />
                    <StatusBadge label={formatEnumLabel(p.paymentType)} tone="info" />
                    <StatusBadge label={formatEnumLabel(p.status)} tone={getPaymentStatusTone(p.status)} />
                  </View>
                  <Text style={styles.title}>{empObj?.name || 'Employee'}</Text>
                  <Text style={styles.meta}>
                    {formatDate(p.paymentDate)} • {formatEnumLabel(p.paymentMethod)}
                  </Text>
                </View>
                <Text style={styles.payAmt}>{formatCurrency(p.netAmount)}</Text>
              </View>
              <View style={styles.actions}>
                <Button
                  title="PDF Voucher"
                  compact
                  variant="outlineYellow"
                  icon={<Share2 size={13} color={colors.accent} />}
                  onPress={() => void salaryService.shareReceiptPdf(p._id, `${p.paymentId}.pdf`)}
                />
                <TouchableOpacity
                  onPress={() =>
                    setDeleteTarget({
                      kind: 'payment',
                      id: p._id,
                      label: p.receiptNumber || p.paymentId,
                    })
                  }
                  style={styles.iconBtn}
                >
                  <Trash2 size={15} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </Card>
          );
        })
      )}

      {/* Calculate & Generate Modal */}
      <ModalSheet
        visible={calcOpen}
        title="Calculate & Generate Salary"
        subtitle={`Month: ${month}`}
        onClose={() => setCalcOpen(false)}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              title="Preview"
              variant="secondary"
              loading={calculating}
              onPress={handleCalculate}
              style={{ flex: 1 }}
            />
            <Button
              title="Generate Sheet"
              loading={generating}
              onPress={handleGenerate}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <Text style={styles.fieldLbl}>Employee</Text>
        <ChipFilter<string>
          options={employees.map((e) => ({ value: e._id, label: e.name }))}
          selected={calcEmpId}
          onSelect={(eid) => {
            setCalcEmpId(eid);
            setPreview(null);
          }}
        />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TextInputField
            label="Bonus (+₹)"
            value={calcBonus}
            onChangeText={setCalcBonus}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Penalty (-₹)"
            value={calcPenalty}
            onChangeText={setCalcPenalty}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
        </View>

        {preview ? (
          <Card highlighted style={{ padding: 12 }}>
            <Text style={styles.previewHead}>{preview.employee.name} Preview</Text>
            <Text style={styles.meta}>
              Paid Days: {preview.attendanceBreakdown.eligiblePaidDays} /{' '}
              {preview.attendanceBreakdown.daysInMonth}
            </Text>
            <Text style={styles.meta}>
              Gross: {formatCurrency(preview.grossBaseSalary)} • OT:{' '}
              {formatCurrency(preview.overtimePay)} • Deductions:{' '}
              {formatCurrency(preview.attendanceDeduction + preview.penaltyDeduction)}
            </Text>
            <Text style={[styles.previewHead, { marginTop: 6 }]}>
              Earned: {formatCurrency(preview.earnedSalary)} • Pending:{' '}
              {formatCurrency(preview.pendingAmount)}
            </Text>
          </Card>
        ) : null}
      </ModalSheet>

      {/* Record Payment Modal */}
      <ModalSheet
        visible={payOpen}
        title="Record Salary Payment / Advance"
        subtitle="Automatically recorded as single Expense (no double-count)"
        onClose={() => setPayOpen(false)}
        footer={<Button title="Confirm Payout" loading={paying} onPress={handleRecordPayment} />}
      >
        <Text style={styles.fieldLbl}>Employee</Text>
        <ChipFilter<string>
          options={employees.map((e) => ({ value: e._id, label: e.name }))}
          selected={payEmpId}
          onSelect={setPayEmpId}
        />

        <Text style={[styles.fieldLbl, { marginTop: 10 }]}>Payment Type</Text>
        <ChipFilter<SalaryPaymentType>
          options={[
            { value: 'salary', label: 'Full Salary' },
            { value: 'partial', label: 'Partial' },
            { value: 'advance', label: 'Advance' },
          ]}
          selected={payType}
          onSelect={setPayType}
        />

        <TextInputField
          label="Amount (₹) *"
          value={payAmount}
          onChangeText={setPayAmount}
          keyboardType="numeric"
          containerStyle={{ marginTop: 10 }}
        />

        <Text style={styles.fieldLbl}>Method</Text>
        <ChipFilter<PaymentMethod>
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'upi', label: 'UPI' },
            { value: 'bank_transfer', label: 'Bank' },
          ]}
          selected={payMethod}
          onSelect={setPayMethod}
        />

        <TextInputField
          label="Payment Date"
          value={payDate}
          onChangeText={setPayDate}
          containerStyle={{ marginTop: 10 }}
        />
        <TextInputField label="Notes" value={payNotes} onChangeText={setPayNotes} />
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.label || ''}?`}
        description="Permanently delete this payroll record."
        forceLabel="Force delete linked payments / linked expense"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  payAmt: { fontSize: 16, fontWeight: '900', color: colors.accent },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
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
  fieldLbl: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  previewHead: { fontSize: 14, fontWeight: '800', color: colors.accent },
});
