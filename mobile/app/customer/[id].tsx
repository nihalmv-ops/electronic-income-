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
import { MapPin, Phone, Plus, Wrench } from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card, KpiCard } from '../../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
  getPaymentStatusTone,
  getWorkStatusTone,
} from '../../src/components/ui/Common';
import { ModalSheet } from '../../src/components/ui/ModalSheet';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { customerService } from '../../src/services/customerService';
import { incomeService } from '../../src/services/incomeService';
import { colors, radius } from '../../src/theme/colors';
import type {
  CustomerPaymentItem,
  CustomerProfileResponse,
  CustomerWorkItem,
} from '../../src/types/customer.types';
import type { PaymentMethod } from '../../src/types/income.types';
import {
  formatCurrency,
  formatDate,
  formatEnumLabel,
  makeIdempotencyKey,
} from '../../src/utils/formatters';

export default function CustomerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfileResponse | null>(null);
  const [works, setWorks] = useState<CustomerWorkItem[]>([]);
  const [payments, setPayments] = useState<CustomerPaymentItem[]>([]);
  const [tab, setTab] = useState<'works' | 'payments'>('works');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [payModal, setPayModal] = useState(false);
  const [selectedWorkId, setSelectedWorkId] = useState<string>('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payNotes, setPayNotes] = useState('');
  const [paying, setPaying] = useState(false);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const [p, w, pay] = await Promise.all([
          customerService.getProfile(id),
          customerService.getWorks(id, 1, 50),
          customerService.getPayments(id, 1, 50),
        ]);
        setProfile(p);
        setWorks(w.items);
        setPayments(pay.items);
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
    void loadAll();
  }, [loadAll]);

  const openCollectModal = (work?: CustomerWorkItem) => {
    setSelectedWorkId(work?._id || '');
    setPayAmount(work && work.balanceAmount > 0 ? String(work.balanceAmount) : '');
    setPayMethod('cash');
    setPayNotes('');
    setPayModal(true);
  };

  const handleRecordPayment = async () => {
    if (!id) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive payment amount.');
      return;
    }
    setPaying(true);
    try {
      await incomeService.create({
        customerId: id,
        workId: selectedWorkId || undefined,
        amount: amt,
        paymentMethod: payMethod,
        notes: payNotes || undefined,
        idempotencyKey: makeIdempotencyKey('cust-pay'),
      });
      setPayModal(false);
      await loadAll();
    } catch (err) {
      Alert.alert('Payment Error', err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setPaying(false);
    }
  };

  if (loading && !profile) {
    return (
      <View style={styles.container}>
        <LoadingState message="Loading customer profile..." />
      </View>
    );
  }

  const cust = profile?.customer;
  const sum = profile?.summary;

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

      {cust && sum ? (
        <>
          <Card highlighted>
            <View style={styles.headerTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{cust.name}</Text>
                <StatusBadge label={cust.customerId} tone="yellow" />
              </View>
              <Button
                title="Collect Pay"
                compact
                icon={<Plus size={14} color={colors.accentText} />}
                onPress={() => openCollectModal()}
              />
            </View>
            <View style={styles.infoList}>
              <View style={styles.infoLine}>
                <Phone size={14} color={colors.accent} />
                <Text style={styles.infoText}>
                  {cust.phone}
                  {cust.alternatePhone ? ` / ${cust.alternatePhone}` : ''}
                </Text>
              </View>
              <View style={styles.infoLine}>
                <MapPin size={14} color={colors.accent} />
                <Text style={styles.infoText}>
                  {cust.location} — {cust.address}
                </Text>
              </View>
              <Text style={styles.regText}>
                Registered: {formatDate(cust.registrationDate)}
              </Text>
            </View>
          </Card>

          <View style={styles.kpiGrid}>
            <KpiCard label="Total Billed" value={formatCurrency(sum.totalBilledAmount)} tone="neutral" />
            <KpiCard label="Amount Received" value={formatCurrency(sum.totalAmountReceived)} tone="success" />
            <KpiCard
              label="Outstanding Balance"
              value={formatCurrency(sum.outstandingBalance)}
              tone={sum.outstandingBalance > 0 ? 'danger' : 'success'}
            />
            <KpiCard
              label="Works (Done / Total)"
              value={`${sum.completedWorks} / ${sum.totalWorks}`}
              subtitle={`${sum.pendingWorks} pending`}
              tone="yellow"
            />
          </View>

          <ChipFilter<'works' | 'payments'>
            options={[
              { value: 'works', label: `Repair History (${works.length})` },
              { value: 'payments', label: `Payment History (${payments.length})` },
            ]}
            selected={tab}
            onSelect={setTab}
          />

          {tab === 'works' ? (
            works.length === 0 ? (
              <EmptyState title="No repair works yet" message="Works assigned to this customer appear here." />
            ) : (
              works.map((w) => (
                <Card key={w._id} style={styles.listCard}>
                  <TouchableOpacity onPress={() => router.push(`/work/${w._id}`)}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{w.title}</Text>
                        <Text style={styles.cardSub}>
                          {w.workNumber} • {formatEnumLabel(w.serviceType)}
                        </Text>
                      </View>
                      <StatusBadge label={formatEnumLabel(w.status)} tone={getWorkStatusTone(w.status)} />
                    </View>
                    <View style={styles.moneyRow}>
                      <Text style={styles.moneyText}>Bill: {formatCurrency(w.totalAmount)}</Text>
                      <Text style={[styles.moneyText, { color: colors.success }]}>
                        Paid: {formatCurrency(w.paidAmount)}
                      </Text>
                      <Text
                        style={[
                          styles.moneyText,
                          { color: w.balanceAmount > 0 ? colors.danger : colors.textSecondary },
                        ]}
                      >
                        Due: {formatCurrency(w.balanceAmount)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  {w.balanceAmount > 0 ? (
                    <View style={{ marginTop: 10 }}>
                      <Button
                        title="Record Payment for Work"
                        variant="outlineYellow"
                        compact
                        onPress={() => openCollectModal(w)}
                      />
                    </View>
                  ) : null}
                </Card>
              ))
            )
          ) : payments.length === 0 ? (
            <EmptyState title="No payments yet" message="Customer payment receipts appear here." />
          ) : (
            payments.map((p) => (
              <Card key={p._id} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{p.receiptNumber}</Text>
                    <Text style={styles.cardSub}>
                      {formatDate(p.paymentDate)} • {formatEnumLabel(p.paymentMethod)}
                    </Text>
                    {p.workId ? (
                      <Text style={styles.cardSub}>
                        Work: {p.workId.workNumber} ({p.workId.title})
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.payVal}>+{formatCurrency(p.amount)}</Text>
                </View>
              </Card>
            ))
          )}
        </>
      ) : null}

      <ModalSheet
        visible={payModal}
        title="Record Customer Payment"
        subtitle={cust?.name}
        onClose={() => setPayModal(false)}
        footer={
          <Button title="Confirm Payment" loading={paying} onPress={handleRecordPayment} />
        }
      >
        <TextInputField
          label="Amount Received (₹) *"
          value={payAmount}
          onChangeText={setPayAmount}
          keyboardType="numeric"
          placeholder="0"
        />
        <Text style={styles.fieldLbl}>Payment Method</Text>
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
          placeholder="Optional payment note"
          containerStyle={{ marginTop: 10 }}
        />
      </ModalSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  name: { fontSize: 20, fontWeight: '900', color: colors.text, marginBottom: 4 },
  infoList: { marginTop: 10, gap: 6 },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoText: { fontSize: 13, color: colors.textSecondary, flex: 1 },
  regText: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  listCard: { padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  cardSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  moneyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  moneyText: { fontSize: 12, fontWeight: '700', color: colors.text },
  payVal: { fontSize: 16, fontWeight: '900', color: colors.success },
  fieldLbl: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
});
