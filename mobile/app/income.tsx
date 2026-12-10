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
import { FileText, Plus, RotateCcw, Share2, Trash2 } from 'lucide-react-native';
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
import { customerService } from '../src/services/customerService';
import { incomeService } from '../src/services/incomeService';
import { workService } from '../src/services/workService';
import { colors, radius } from '../src/theme/colors';
import type { CustomerListItem } from '../src/types/customer.types';
import type {
  IncomeRecord,
  IncomeSummary,
  PaymentMethod,
} from '../src/types/income.types';
import type { WorkRecord } from '../src/types/work.types';
import {
  formatCurrency,
  formatDate,
  formatEnumLabel,
  makeIdempotencyKey,
  toIsoDateInput,
} from '../src/utils/formatters';

export default function IncomeScreen() {
  const [summary, setSummary] = useState<IncomeSummary | null>(null);
  const [items, setItems] = useState<IncomeRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [customerWorks, setCustomerWorks] = useState<WorkRecord[]>([]);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add payment modal
  const [addOpen, setAddOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [workId, setWorkId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(toIsoDateInput());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [txRef, setTxRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Refund modal
  const [refundTarget, setRefundTarget] = useState<IncomeRecord | null>(null);
  const [refundAmt, setRefundAmt] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  // Permanent delete modal
  const [deleteTarget, setDeleteTarget] = useState<IncomeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const [sum, list, custRes] = await Promise.all([
          incomeService.getSummary(),
          incomeService.list({ search, paymentMethod: methodFilter, limit: 50 }),
          customerService.list({ status: 'active', limit: 100 }),
        ]);
        setSummary(sum);
        setItems(list.items);
        setCustomers(custRes.items);
        if (custRes.items[0] && !customerId) {
          setCustomerId(custRes.items[0]._id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load income.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, methodFilter, customerId]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!customerId) {
      setCustomerWorks([]);
      return;
    }
    void workService
      .list({ customerId, limit: 50 })
      .then((res) => setCustomerWorks(res.items))
      .catch(() => setCustomerWorks([]));
  }, [customerId]);

  const selectedWork = customerWorks.find((w) => w._id === workId);

  const handleCreatePayment = async () => {
    setFormError(null);
    const num = Number(amount);
    if (!customerId || !num || num <= 0) {
      setFormError('Select customer and enter positive payment amount.');
      return;
    }
    setSaving(true);
    try {
      await incomeService.create({
        customerId,
        workId: workId || undefined,
        amount: num,
        paymentDate,
        paymentMethod,
        transactionReference: txRef.trim() || undefined,
        notes: notes.trim() || undefined,
        idempotencyKey: makeIdempotencyKey('inc'),
      });
      setAddOpen(false);
      setAmount('');
      setTxRef('');
      setNotes('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleRefund = async () => {
    if (!refundTarget) return;
    const amt = Number(refundAmt);
    if (!amt || amt <= 0 || !refundReason.trim()) {
      Alert.alert('Invalid Refund', 'Enter positive amount and reason.');
      return;
    }
    setRefunding(true);
    try {
      await incomeService.refund(refundTarget._id, {
        amount: amt,
        reason: refundReason.trim(),
      });
      setRefundTarget(null);
      setRefundAmt('');
      setRefundReason('');
      await loadAll();
    } catch (err) {
      Alert.alert('Refund Error', err instanceof Error ? err.message : 'Refund failed.');
    } finally {
      setRefunding(false);
    }
  };

  const handleSharePdf = async (item: IncomeRecord) => {
    try {
      await incomeService.shareReceiptPdf(item._id, item.receiptNumber);
    } catch (err) {
      Alert.alert('Receipt Error', err instanceof Error ? err.message : 'PDF download failed.');
    }
  };

  const handlePermanentDelete = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await incomeService.deletePermanent(deleteTarget._id, force);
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
        data={items}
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
            {summary ? (
              <View style={styles.kpiGrid}>
                <KpiCard label="Today" value={formatCurrency(summary.todayIncome)} tone="success" />
                <KpiCard label="Weekly" value={formatCurrency(summary.weeklyIncome)} tone="yellow" />
                <KpiCard label="Monthly" value={formatCurrency(summary.monthlyIncome)} tone="success" />
                <KpiCard
                  label="Pending Dues"
                  value={formatCurrency(summary.pendingCustomerPayments)}
                  tone="danger"
                />
                <KpiCard
                  label="Cash / UPI / Bank"
                  value={`${formatCurrency(summary.cashIncome)} / ${formatCurrency(summary.upiIncome)}`}
                  subtitle={`Bank: ${formatCurrency(summary.bankTransferIncome)}`}
                  tone="info"
                  style={{ minWidth: '100%' }}
                />
              </View>
            ) : null}

            <View style={styles.searchRow}>
              <View style={{ flex: 1 }}>
                <TextInputField
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search receipt, payment ID, notes..."
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <Button
                title="Add"
                icon={<Plus size={16} color={colors.accentText} />}
                onPress={() => setAddOpen(true)}
                style={{ paddingHorizontal: 14, paddingVertical: 11 }}
              />
            </View>

            <ChipFilter<'all' | PaymentMethod>
              options={[
                { value: 'all', label: 'All' },
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'UPI' },
                { value: 'bank_transfer', label: 'Bank' },
                { value: 'card', label: 'Card' },
              ]}
              selected={methodFilter}
              onSelect={setMethodFilter}
            />

            {error ? <ErrorBanner message={error} onRetry={() => loadAll()} /> : null}
            {loading && items.length === 0 ? <LoadingState message="Loading payments..." /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? <EmptyState title="No payments found" message="Record a payment to start." /> : undefined
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.topRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.badges}>
                  <StatusBadge label={item.receiptNumber} tone="yellow" />
                  <StatusBadge
                    label={formatEnumLabel(item.status)}
                    tone={getPaymentStatusTone(item.status)}
                  />
                  {item.entryType === 'refund' ? (
                    <StatusBadge label="REFUND" tone="danger" />
                  ) : null}
                </View>
                <Text style={styles.custName}>
                  {item.customerId?.name || 'Customer'} ({item.customerId?.phone || '—'})
                </Text>
                {item.workId ? (
                  <Text style={styles.sub}>
                    {item.workId.workNumber} — {item.workId.title}
                  </Text>
                ) : null}
                <Text style={styles.meta}>
                  {formatDate(item.paymentDate)} • {formatEnumLabel(item.paymentMethod)}
                  {item.transactionReference ? ` • Ref: ${item.transactionReference}` : ''}
                </Text>
              </View>
              <Text
                style={[
                  styles.amt,
                  { color: item.signedAmount >= 0 ? colors.success : colors.danger },
                ]}
              >
                {item.signedAmount >= 0 ? '+' : ''}
                {formatCurrency(item.signedAmount)}
              </Text>
            </View>

            <View style={styles.cardActions}>
              <Button
                title="PDF Receipt"
                compact
                variant="outlineYellow"
                icon={<Share2 size={13} color={colors.accent} />}
                onPress={() => handleSharePdf(item)}
              />
              {item.entryType === 'payment' && item.status !== 'refunded' ? (
                <Button
                  title="Refund"
                  compact
                  variant="secondary"
                  icon={<RotateCcw size={13} color={colors.text} />}
                  onPress={() => {
                    setRefundTarget(item);
                    setRefundAmt(String(item.amount - (item.refundedAmount || 0)));
                    setRefundReason('');
                  }}
                />
              ) : null}
              <TouchableOpacity
                onPress={() => setDeleteTarget(item)}
                style={styles.delBtn}
              >
                <Trash2 size={15} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </Card>
        )}
      />

      {/* Add Payment Modal */}
      <ModalSheet
        visible={addOpen}
        title="Record Customer Payment"
        subtitle="Counts only actual received funds"
        onClose={() => setAddOpen(false)}
        footer={<Button title="Save Payment" loading={saving} onPress={handleCreatePayment} />}
      >
        {formError ? <ErrorBanner message={formError} /> : null}

        <Text style={styles.fieldLbl}>Customer *</Text>
        <ChipFilter<string>
          options={customers.map((c) => ({ value: c._id, label: c.name }))}
          selected={customerId}
          onSelect={(cid) => {
            setCustomerId(cid);
            setWorkId('');
          }}
        />

        {customerWorks.length > 0 ? (
          <View style={{ marginTop: 10 }}>
            <Text style={styles.fieldLbl}>Repair Work (Optional)</Text>
            <ChipFilter<string>
              options={[
                { value: '', label: 'General / Advance' },
                ...customerWorks.map((w) => ({
                  value: w._id,
                  label: `${w.workNumber} (${formatCurrency(w.balanceAmount)} due)`,
                })),
              ]}
              selected={workId}
              onSelect={(wid) => {
                setWorkId(wid);
                const w = customerWorks.find((x) => x._id === wid);
                if (w && w.balanceAmount > 0) setAmount(String(w.balanceAmount));
              }}
            />
          </View>
        ) : null}

        {selectedWork ? (
          <Card highlighted style={{ padding: 10, marginTop: 10 }}>
            <Text style={styles.snapText}>
              Total Bill: {formatCurrency(selectedWork.totalAmount)} • Paid:{' '}
              {formatCurrency(selectedWork.paidAmount)} • Balance:{' '}
              {formatCurrency(selectedWork.balanceAmount)}
            </Text>
          </Card>
        ) : null}

        <TextInputField
          label="Payment Amount (₹) *"
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="0"
          containerStyle={{ marginTop: 12 }}
        />

        <Text style={styles.fieldLbl}>Payment Method</Text>
        <ChipFilter<PaymentMethod>
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'upi', label: 'UPI' },
            { value: 'bank_transfer', label: 'Bank' },
            { value: 'card', label: 'Card' },
          ]}
          selected={paymentMethod}
          onSelect={setPaymentMethod}
        />

        <TextInputField
          label="Payment Date (YYYY-MM-DD)"
          value={paymentDate}
          onChangeText={setPaymentDate}
          containerStyle={{ marginTop: 10 }}
        />
        <TextInputField
          label="Transaction Ref (Optional)"
          value={txRef}
          onChangeText={setTxRef}
          placeholder="UTR / UPI Ref"
        />
        <TextInputField label="Notes" value={notes} onChangeText={setNotes} />
      </ModalSheet>

      {/* Refund Modal */}
      <ModalSheet
        visible={Boolean(refundTarget)}
        title={`Refund ${refundTarget?.receiptNumber || ''}`}
        onClose={() => setRefundTarget(null)}
        footer={<Button title="Confirm Refund" variant="danger" loading={refunding} onPress={handleRefund} />}
      >
        <TextInputField
          label="Refund Amount (₹) *"
          value={refundAmt}
          onChangeText={setRefundAmt}
          keyboardType="numeric"
        />
        <TextInputField
          label="Reason *"
          value={refundReason}
          onChangeText={setRefundReason}
          placeholder="Why is this refunded?"
        />
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.receiptNumber || 'Payment'}?`}
        description="Permanently deletes this payment entry and recalculates the repair work balance."
        forceLabel="Force delete even if linked refunds exist"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handlePermanentDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  listContent: { padding: 16, paddingBottom: 32, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  card: { padding: 14 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
  custName: { fontSize: 15, fontWeight: '800', color: colors.text },
  sub: { fontSize: 12, color: colors.accent, marginTop: 2 },
  meta: { fontSize: 11, color: colors.textSecondary, marginTop: 3 },
  amt: { fontSize: 16, fontWeight: '900' },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  delBtn: {
    marginLeft: 'auto',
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
  snapText: { fontSize: 12, color: colors.accent, fontWeight: '700' },
});
