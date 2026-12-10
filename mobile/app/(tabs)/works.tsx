import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CheckCircle2,
  MapPin,
  Plus,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
  getPaymentStatusTone,
  getWorkStatusTone,
} from '../../src/components/ui/Common';
import { DeleteConfirmModal } from '../../src/components/ui/DeleteConfirmModal';
import { ModalSheet } from '../../src/components/ui/ModalSheet';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { customerService } from '../../src/services/customerService';
import { employeeService } from '../../src/services/employeeService';
import { expenseService } from '../../src/services/expenseService';
import { workService } from '../../src/services/workService';
import { colors, radius } from '../../src/theme/colors';
import type { CustomerListItem } from '../../src/types/customer.types';
import type { ExpenseCategoryItem } from '../../src/types/expense.types';
import type { PaymentMethod } from '../../src/types/income.types';
import type { EmployeeListItem } from '../../src/types/payroll.types';
import type {
  ListWorksResponse,
  WorkPriority,
  WorkRecord,
  WorkServiceType,
} from '../../src/types/work.types';
import {
  formatCurrency,
  formatDate,
  formatEnumLabel,
  toIsoDateInput,
} from '../../src/utils/formatters';

type StatusFilter = 'all' | 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';

export default function WorksScreen() {
  const router = useRouter();
  const [works, setWorks] = useState<WorkRecord[]>([]);
  const [summary, setSummary] = useState<ListWorksResponse['summary'] | null>(null);
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryItem[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Client Work modal
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [useNewCustomer, setUseNewCustomer] = useState(false);
  const [quickForm, setQuickForm] = useState({
    customerId: '',
    newName: '',
    newPhone: '',
    title: '',
    place: '',
    workDate: toIsoDateInput(),
    totalBillAmount: '',
    receivedAmount: '',
    paymentMethod: 'cash' as PaymentMethod,
    expenseAmount: '0',
    expenseCategory: 'electrical_materials',
    expenseDescription: '',
    expensePaymentMethod: 'cash' as PaymentMethod,
    notes: '',
  });

  // Full Create Work modal
  const [fullOpen, setFullOpen] = useState(false);
  const [fullSaving, setFullSaving] = useState(false);
  const [fullError, setFullError] = useState<string | null>(null);
  const [fullForm, setFullForm] = useState({
    customerId: '',
    title: '',
    description: '',
    serviceType: 'wiring' as WorkServiceType,
    priority: 'medium' as WorkPriority,
    locationAddress: '',
    scheduledDate: toIsoDateInput(),
    assignedEmployeeIds: [] as string[],
    laborCharge: '0',
    otherCharges: '0',
    discount: '0',
    materials: [] as Array<{
      name: string;
      quantity: string;
      unitCost: string;
      customerCharge: string;
    }>,
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<WorkRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadWorks = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const res = await workService.list({
          search,
          status: statusFilter,
          pendingPaymentsOnly: pendingOnly,
          limit: 50,
        });
        setWorks(res.items);
        setSummary(res.summary);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load repair works.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, statusFilter, pendingOnly]
  );

  const loadPickers = useCallback(async () => {
    try {
      const [custRes, empList, catList] = await Promise.all([
        customerService.list({ status: 'active', limit: 100 }),
        employeeService.list(true),
        expenseService.listCategories(false),
      ]);
      setCustomers(custRes.items);
      setEmployees(empList);
      setCategories(catList);
      if (custRes.items[0] && !quickForm.customerId) {
        setQuickForm((q) => ({ ...q, customerId: custRes.items[0]._id }));
      }
      if (custRes.items[0] && !fullForm.customerId) {
        setFullForm((f) => ({
          ...f,
          customerId: custRes.items[0]._id,
          locationAddress: custRes.items[0].address,
        }));
      }
    } catch {
      // ignore picker load failures silently
    }
  }, [quickForm.customerId, fullForm.customerId]);

  useFocusEffect(
    useCallback(() => {
      void loadWorks();
      void loadPickers();
    }, [loadWorks, loadPickers])
  );

  const quickProfitPreview = useMemo(() => {
    const bill = Number(quickForm.totalBillAmount || quickForm.receivedAmount || 0);
    const recv = Number(quickForm.receivedAmount || 0);
    const exp = Number(quickForm.expenseAmount || 0);
    return {
      bill,
      pending: Math.max(0, bill - recv),
      billedProfit: bill - exp,
      realizedProfit: recv - exp,
    };
  }, [quickForm]);

  const fullTotalsPreview = useMemo(() => {
    let matCost = 0;
    let matCharge = 0;
    for (const m of fullForm.materials) {
      const q = Number(m.quantity || 0);
      const u = Number(m.unitCost || 0);
      const c = Number(m.customerCharge || 0);
      matCost += q * u;
      matCharge += c;
    }
    const labor = Number(fullForm.laborCharge || 0);
    const other = Number(fullForm.otherCharges || 0);
    const disc = Number(fullForm.discount || 0);
    const totalBill = Math.max(0, matCharge + labor + other - disc);
    return { matCost, matCharge, totalBill, estProfit: totalBill - matCost };
  }, [fullForm]);

  const handleQuickSubmit = async () => {
    setQuickError(null);
    if (!quickForm.title.trim() || !quickForm.place.trim()) {
      setQuickError('Work title and place are required.');
      return;
    }
    if (useNewCustomer && (!quickForm.newName.trim() || !quickForm.newPhone.trim())) {
      setQuickError('New client name and phone are required.');
      return;
    }
    if (!useNewCustomer && !quickForm.customerId) {
      setQuickError('Select an existing customer or switch to New Client.');
      return;
    }

    const received = Number(quickForm.receivedAmount || 0);
    const totalBill = quickForm.totalBillAmount
      ? Number(quickForm.totalBillAmount)
      : received;
    const expenseAmt = Number(quickForm.expenseAmount || 0);

    setQuickSaving(true);
    try {
      await workService.quickComplete({
        customerId: useNewCustomer ? undefined : quickForm.customerId,
        newCustomer: useNewCustomer
          ? { name: quickForm.newName.trim(), phone: quickForm.newPhone.trim() }
          : undefined,
        title: quickForm.title.trim(),
        place: quickForm.place.trim(),
        workDate: quickForm.workDate,
        receivedAmount: received,
        totalBillAmount: totalBill,
        paymentMethod: quickForm.paymentMethod,
        expenseAmount: expenseAmt,
        expenseCategory: quickForm.expenseCategory,
        expenseDescription: quickForm.expenseDescription.trim() || undefined,
        expensePaymentMethod: quickForm.expensePaymentMethod,
        notes: quickForm.notes.trim() || undefined,
      });
      setQuickOpen(false);
      setQuickForm((q) => ({
        ...q,
        newName: '',
        newPhone: '',
        title: '',
        place: '',
        totalBillAmount: '',
        receivedAmount: '',
        expenseAmount: '0',
        expenseDescription: '',
        notes: '',
      }));
      await loadWorks();
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Failed to save quick job.');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleFullSubmit = async () => {
    setFullError(null);
    if (!fullForm.customerId || !fullForm.title.trim() || !fullForm.locationAddress.trim()) {
      setFullError('Customer, work title, and address are required.');
      return;
    }
    setFullSaving(true);
    try {
      await workService.create({
        customerId: fullForm.customerId,
        title: fullForm.title.trim(),
        description: fullForm.description.trim() || undefined,
        serviceType: fullForm.serviceType,
        locationAddress: fullForm.locationAddress.trim(),
        priority: fullForm.priority,
        status: fullForm.assignedEmployeeIds.length > 0 ? 'assigned' : 'new',
        scheduledDate: fullForm.scheduledDate || undefined,
        assignedEmployeeIds: fullForm.assignedEmployeeIds,
        materials: fullForm.materials
          .filter((m) => m.name.trim())
          .map((m) => ({
            name: m.name.trim(),
            quantity: Number(m.quantity || 1),
            unitCost: Number(m.unitCost || 0),
            customerCharge: Number(m.customerCharge || 0),
          })),
        materialCost: fullTotalsPreview.matCost,
        materialCustomerCharge: fullTotalsPreview.matCharge,
        laborCharge: Number(fullForm.laborCharge || 0),
        otherCharges: Number(fullForm.otherCharges || 0),
        discount: Number(fullForm.discount || 0),
        notes: fullForm.notes.trim() || undefined,
      });
      setFullOpen(false);
      setFullForm((f) => ({
        ...f,
        title: '',
        description: '',
        laborCharge: '0',
        otherCharges: '0',
        discount: '0',
        materials: [],
        notes: '',
      }));
      await loadWorks();
    } catch (err) {
      setFullError(err instanceof Error ? err.message : 'Failed to create work.');
    } finally {
      setFullSaving(false);
    }
  };

  const handleDeleteWork = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await workService.delete(deleteTarget._id, force);
      setDeleteTarget(null);
      await loadWorks();
    } catch (err) {
      Alert.alert('Delete Blocked', err instanceof Error ? err.message : 'Unable to delete work.');
    } finally {
      setDeleting(false);
    }
  };

  const profitSum = summary?.completedProfitSummary;

  return (
    <View style={styles.container}>
      <FlatList
        data={works}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadWorks(true);
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 8 }}>
            {/* Action buttons */}
            <View style={styles.actionRow}>
              <Button
                title="Quick Client Work"
                icon={<Zap size={16} color={colors.accentText} />}
                onPress={() => setQuickOpen(true)}
                style={{ flex: 1 }}
              />
              <Button
                title="Full Work"
                variant="outlineYellow"
                icon={<Plus size={16} color={colors.accent} />}
                onPress={() => setFullOpen(true)}
                style={{ flex: 1 }}
              />
            </View>

            {/* Completed Profit Overview */}
            {profitSum && profitSum.completedCount > 0 ? (
              <Card highlighted style={styles.profitStrip}>
                <Text style={styles.stripTitle}>
                  Completed Works Profit ({profitSum.completedCount} jobs)
                </Text>
                <View style={styles.stripRow}>
                  <View style={styles.stripCell}>
                    <Text style={styles.stripLbl}>Billed</Text>
                    <Text style={styles.stripVal}>{formatCurrency(profitSum.totalBilled)}</Text>
                  </View>
                  <View style={styles.stripCell}>
                    <Text style={styles.stripLbl}>Costs</Text>
                    <Text style={[styles.stripVal, { color: colors.danger }]}>
                      {formatCurrency(profitSum.totalDirectCost)}
                    </Text>
                  </View>
                  <View style={styles.stripCell}>
                    <Text style={styles.stripLbl}>Realized Profit</Text>
                    <Text
                      style={[
                        styles.stripVal,
                        {
                          color:
                            profitSum.totalRealizedProfit >= 0 ? colors.success : colors.danger,
                        },
                      ]}
                    >
                      {formatCurrency(profitSum.totalRealizedProfit)}
                    </Text>
                  </View>
                </View>
              </Card>
            ) : null}

            {/* Search & Filters */}
            <TextInputField
              value={search}
              onChangeText={setSearch}
              placeholder="Search work ID, title, customer..."
              containerStyle={{ marginBottom: 0 }}
            />

            <ChipFilter<StatusFilter>
              options={[
                { value: 'all', label: `All (${summary?.all ?? 0})` },
                { value: 'new', label: `New (${summary?.new ?? 0})` },
                { value: 'assigned', label: `Assigned (${summary?.assigned ?? 0})` },
                { value: 'in_progress', label: `Active (${summary?.in_progress ?? 0})` },
                { value: 'completed', label: `Done (${summary?.completed ?? 0})` },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
              selected={statusFilter}
              onSelect={setStatusFilter}
            />

            <TouchableOpacity
              onPress={() => setPendingOnly((p) => !p)}
              style={[styles.pendingToggle, pendingOnly && styles.pendingToggleActive]}
            >
              <Text style={[styles.pendingText, pendingOnly && { color: colors.accent }]}>
                Show Only Pending Customer Payments ({summary?.pendingPaymentsCount ?? 0})
              </Text>
            </TouchableOpacity>

            {error ? <ErrorBanner message={error} onRetry={() => loadWorks()} /> : null}
            {loading && works.length === 0 ? <LoadingState message="Loading works..." /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              title="No repair works found"
              message="Tap Quick Client Work for instant 1-step entry or Full Work for detailed jobs."
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <Card style={styles.workCard}>
            <TouchableOpacity onPress={() => router.push(`/work/${item._id}`)}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <View style={styles.badgeLine}>
                    <StatusBadge label={item.workNumber} tone="yellow" />
                    <StatusBadge
                      label={formatEnumLabel(item.status)}
                      tone={getWorkStatusTone(item.status)}
                    />
                    <StatusBadge
                      label={formatEnumLabel(item.paymentStatus)}
                      tone={getPaymentStatusTone(item.paymentStatus)}
                    />
                  </View>
                  <Text style={styles.workTitle}>{item.title}</Text>
                  <Text style={styles.workSub}>
                    {item.customerId?.name || 'Customer'} • {item.customerId?.phone}
                  </Text>
                  <View style={styles.locLine}>
                    <MapPin size={12} color={colors.textMuted} />
                    <Text style={styles.locText} numberOfLines={1}>
                      {item.locationAddress}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.moneyGrid}>
                <View style={styles.moneyCell}>
                  <Text style={styles.moneyLbl}>Bill</Text>
                  <Text style={styles.moneyVal}>{formatCurrency(item.totalAmount)}</Text>
                </View>
                <View style={styles.moneyCell}>
                  <Text style={styles.moneyLbl}>Received</Text>
                  <Text style={[styles.moneyVal, { color: colors.success }]}>
                    {formatCurrency(item.paidAmount)}
                  </Text>
                </View>
                <View style={styles.moneyCell}>
                  <Text style={styles.moneyLbl}>Balance</Text>
                  <Text
                    style={[
                      styles.moneyVal,
                      { color: item.balanceAmount > 0 ? colors.danger : colors.textSecondary },
                    ]}
                  >
                    {formatCurrency(item.balanceAmount)}
                  </Text>
                </View>
                {item.profitSummary ? (
                  <View style={styles.moneyCell}>
                    <Text style={styles.moneyLbl}>Profit</Text>
                    <Text
                      style={[
                        styles.moneyVal,
                        {
                          color:
                            item.profitSummary.realizedProfit >= 0
                              ? colors.accent
                              : colors.danger,
                        },
                      ]}
                    >
                      {formatCurrency(item.profitSummary.realizedProfit)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </TouchableOpacity>

            <View style={styles.cardFooter}>
              <Text style={styles.dateText}>
                {formatDate(item.completedDate || item.scheduledDate || item.registrationDate)}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Button
                  title="Open"
                  compact
                  variant="secondary"
                  onPress={() => router.push(`/work/${item._id}`)}
                />
                <TouchableOpacity onPress={() => setDeleteTarget(item)} style={styles.delBtn}>
                  <Trash2 size={15} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          </Card>
        )}
      />

      {/* Quick Client Work Modal */}
      <ModalSheet
        visible={quickOpen}
        title="Quick Client Work + Profit"
        subtitle="1-step Client, Work, Date, Place, Received & Expense"
        onClose={() => setQuickOpen(false)}
        footer={
          <Button
            title="Save Completed Job"
            loading={quickSaving}
            onPress={handleQuickSubmit}
          />
        }
      >
        {quickError ? <ErrorBanner message={quickError} /> : null}

        <View style={styles.switchRow}>
          <TouchableOpacity
            onPress={() => setUseNewCustomer(false)}
            style={[styles.switchPill, !useNewCustomer && styles.switchPillActive]}
          >
            <Text style={[styles.switchText, !useNewCustomer && styles.switchTextActive]}>
              Existing Client
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setUseNewCustomer(true)}
            style={[styles.switchPill, useNewCustomer && styles.switchPillActive]}
          >
            <Text style={[styles.switchText, useNewCustomer && styles.switchTextActive]}>
              + New Client
            </Text>
          </TouchableOpacity>
        </View>

        {useNewCustomer ? (
          <>
            <TextInputField
              label="Client Name *"
              value={quickForm.newName}
              onChangeText={(v) => setQuickForm((q) => ({ ...q, newName: v }))}
              placeholder="Client name"
            />
            <TextInputField
              label="Client Phone *"
              value={quickForm.newPhone}
              onChangeText={(v) => setQuickForm((q) => ({ ...q, newPhone: v }))}
              keyboardType="phone-pad"
              placeholder="Phone number"
            />
          </>
        ) : (
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.fieldLabel}>Select Customer *</Text>
            <ChipFilter<string>
              options={customers.map((c) => ({
                value: c._id,
                label: `${c.name} (${c.location})`,
              }))}
              selected={quickForm.customerId}
              onSelect={(cid) => {
                const picked = customers.find((c) => c._id === cid);
                setQuickForm((q) => ({
                  ...q,
                  customerId: cid,
                  place: q.place || picked?.location || '',
                }));
              }}
            />
          </View>
        )}

        <TextInputField
          label="Work Description / Title *"
          value={quickForm.title}
          onChangeText={(v) => setQuickForm((q) => ({ ...q, title: v }))}
          placeholder="e.g., Inverter installation & wiring"
        />
        <TextInputField
          label="Place / Site Location *"
          value={quickForm.place}
          onChangeText={(v) => setQuickForm((q) => ({ ...q, place: v }))}
          placeholder="Place / Address"
        />
        <TextInputField
          label="Work Date (YYYY-MM-DD)"
          value={quickForm.workDate}
          onChangeText={(v) => setQuickForm((q) => ({ ...q, workDate: v }))}
        />

        <View style={styles.twoCol}>
          <TextInputField
            label="Received Money (₹)"
            value={quickForm.receivedAmount}
            onChangeText={(v) => setQuickForm((q) => ({ ...q, receivedAmount: v }))}
            keyboardType="numeric"
            placeholder="0"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Total Bill (₹)"
            value={quickForm.totalBillAmount}
            onChangeText={(v) => setQuickForm((q) => ({ ...q, totalBillAmount: v }))}
            keyboardType="numeric"
            placeholder="Same as received"
            containerStyle={{ flex: 1 }}
          />
        </View>

        <Text style={styles.fieldLabel}>Income Payment Method</Text>
        <ChipFilter<PaymentMethod>
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'upi', label: 'UPI' },
            { value: 'bank_transfer', label: 'Bank' },
          ]}
          selected={quickForm.paymentMethod}
          onSelect={(m) => setQuickForm((q) => ({ ...q, paymentMethod: m }))}
        />

        <View style={[styles.twoCol, { marginTop: 10 }]}>
          <TextInputField
            label="Job Expense (₹)"
            value={quickForm.expenseAmount}
            onChangeText={(v) => setQuickForm((q) => ({ ...q, expenseAmount: v }))}
            keyboardType="numeric"
            placeholder="0"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Expense Note"
            value={quickForm.expenseDescription}
            onChangeText={(v) => setQuickForm((q) => ({ ...q, expenseDescription: v }))}
            placeholder="Wire, MCB, fuel..."
            containerStyle={{ flex: 1 }}
          />
        </View>

        {categories.length > 0 ? (
          <View style={{ marginBottom: 10 }}>
            <Text style={styles.fieldLabel}>Expense Category</Text>
            <ChipFilter<string>
              options={categories.map((c) => ({ value: c.slug, label: c.name }))}
              selected={quickForm.expenseCategory}
              onSelect={(slug) => setQuickForm((q) => ({ ...q, expenseCategory: slug }))}
            />
          </View>
        ) : null}

        <Card highlighted style={{ padding: 12, marginTop: 4 }}>
          <Text style={styles.previewHead}>Live Profit Preview</Text>
          <View style={styles.previewRow}>
            <Text style={styles.previewLbl}>Pending Balance:</Text>
            <Text style={styles.previewVal}>{formatCurrency(quickProfitPreview.pending)}</Text>
          </View>
          <View style={styles.previewRow}>
            <Text style={styles.previewLbl}>Realized Profit (Received - Expense):</Text>
            <Text
              style={[
                styles.previewVal,
                {
                  color:
                    quickProfitPreview.realizedProfit >= 0 ? colors.success : colors.danger,
                },
              ]}
            >
              {formatCurrency(quickProfitPreview.realizedProfit)}
            </Text>
          </View>
        </Card>
      </ModalSheet>

      {/* Full Create Work Modal */}
      <ModalSheet
        visible={fullOpen}
        title="Register Full Repair Work"
        subtitle="Schedule job, assign staff & itemize materials"
        onClose={() => setFullOpen(false)}
        footer={<Button title="Create Repair Work" loading={fullSaving} onPress={handleFullSubmit} />}
      >
        {fullError ? <ErrorBanner message={fullError} /> : null}
        <Text style={styles.fieldLabel}>Customer *</Text>
        <ChipFilter<string>
          options={customers.map((c) => ({ value: c._id, label: c.name }))}
          selected={fullForm.customerId}
          onSelect={(cid) => {
            const cust = customers.find((c) => c._id === cid);
            setFullForm((f) => ({
              ...f,
              customerId: cid,
              locationAddress: cust?.address || f.locationAddress,
            }));
          }}
        />

        <TextInputField
          label="Work Title *"
          value={fullForm.title}
          onChangeText={(v) => setFullForm((f) => ({ ...f, title: v }))}
          placeholder="3-Phase DB Board Replacement"
          containerStyle={{ marginTop: 10 }}
        />
        <TextInputField
          label="Site Address *"
          value={fullForm.locationAddress}
          onChangeText={(v) => setFullForm((f) => ({ ...f, locationAddress: v }))}
        />

        <Text style={styles.fieldLabel}>Service Type</Text>
        <ChipFilter<WorkServiceType>
          options={[
            { value: 'wiring', label: 'Wiring' },
            { value: 'appliance_repair', label: 'Appliance' },
            { value: 'panel_upgrade', label: 'Panel' },
            { value: 'lighting', label: 'Lighting' },
            { value: 'maintenance', label: 'Maintenance' },
            { value: 'installation', label: 'Installation' },
          ]}
          selected={fullForm.serviceType}
          onSelect={(s) => setFullForm((f) => ({ ...f, serviceType: s }))}
        />

        <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Assign Employees</Text>
        <View style={styles.empWrap}>
          {employees.map((emp) => {
            const selected = fullForm.assignedEmployeeIds.includes(emp._id);
            return (
              <TouchableOpacity
                key={emp._id}
                onPress={() =>
                  setFullForm((f) => ({
                    ...f,
                    assignedEmployeeIds: selected
                      ? f.assignedEmployeeIds.filter((id) => id !== emp._id)
                      : [...f.assignedEmployeeIds, emp._id],
                  }))
                }
                style={[styles.empChip, selected && styles.empChipActive]}
              >
                <Text style={[styles.empChipText, selected && styles.empChipTextActive]}>
                  {emp.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.twoCol, { marginTop: 12 }]}>
          <TextInputField
            label="Labour (₹)"
            value={fullForm.laborCharge}
            onChangeText={(v) => setFullForm((f) => ({ ...f, laborCharge: v }))}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Other Charges (₹)"
            value={fullForm.otherCharges}
            onChangeText={(v) => setFullForm((f) => ({ ...f, otherCharges: v }))}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Discount (₹)"
            value={fullForm.discount}
            onChangeText={(v) => setFullForm((f) => ({ ...f, discount: v }))}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
        </View>

        <View style={styles.matHeader}>
          <Text style={styles.fieldLabel}>Materials ({fullForm.materials.length})</Text>
          <Button
            title="+ Material"
            compact
            variant="outlineYellow"
            onPress={() =>
              setFullForm((f) => ({
                ...f,
                materials: [
                  ...f.materials,
                  { name: '', quantity: '1', unitCost: '0', customerCharge: '0' },
                ],
              }))
            }
          />
        </View>

        {fullForm.materials.map((m, idx) => (
          <View key={idx} style={styles.matCard}>
            <TextInputField
              label={`Item #${idx + 1} Name`}
              value={m.name}
              onChangeText={(v) =>
                setFullForm((f) => ({
                  ...f,
                  materials: f.materials.map((it, i) => (i === idx ? { ...it, name: v } : it)),
                }))
              }
              placeholder="MCB / Cable"
            />
            <View style={styles.twoCol}>
              <TextInputField
                label="Qty"
                value={m.quantity}
                keyboardType="numeric"
                onChangeText={(v) =>
                  setFullForm((f) => ({
                    ...f,
                    materials: f.materials.map((it, i) =>
                      i === idx ? { ...it, quantity: v } : it
                    ),
                  }))
                }
                containerStyle={{ flex: 1 }}
              />
              <TextInputField
                label="Unit Cost"
                value={m.unitCost}
                keyboardType="numeric"
                onChangeText={(v) =>
                  setFullForm((f) => ({
                    ...f,
                    materials: f.materials.map((it, i) =>
                      i === idx ? { ...it, unitCost: v } : it
                    ),
                  }))
                }
                containerStyle={{ flex: 1 }}
              />
              <TextInputField
                label="Cust. Charge"
                value={m.customerCharge}
                keyboardType="numeric"
                onChangeText={(v) =>
                  setFullForm((f) => ({
                    ...f,
                    materials: f.materials.map((it, i) =>
                      i === idx ? { ...it, customerCharge: v } : it
                    ),
                  }))
                }
                containerStyle={{ flex: 1 }}
              />
            </View>
          </View>
        ))}

        <Card highlighted style={{ padding: 12 }}>
          <View style={styles.previewRow}>
            <Text style={styles.previewLbl}>Total Customer Bill:</Text>
            <Text style={styles.previewVal}>{formatCurrency(fullTotalsPreview.totalBill)}</Text>
          </View>
          <View style={styles.previewRow}>
            <Text style={styles.previewLbl}>Estimated Profit (Bill - Material Cost):</Text>
            <Text style={[styles.previewVal, { color: colors.accent }]}>
              {formatCurrency(fullTotalsPreview.estProfit)}
            </Text>
          </View>
        </Card>
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.workNumber || 'Work'}?`}
        description="Delete this repair work. Toggle Force delete to also delete linked payments and expenses."
        forceLabel="Force delete linked payments & expenses"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteWork}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  listContent: { padding: 16, paddingBottom: 32, gap: 12 },
  actionRow: { flexDirection: 'row', gap: 10 },
  profitStrip: { padding: 12 },
  stripTitle: { fontSize: 12, fontWeight: '800', color: colors.accent, marginBottom: 8 },
  stripRow: { flexDirection: 'row', gap: 8 },
  stripCell: { flex: 1 },
  stripLbl: { fontSize: 10, color: colors.textSecondary, fontWeight: '700' },
  stripVal: { fontSize: 14, color: colors.text, fontWeight: '800', marginTop: 2 },
  pendingToggle: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  pendingToggleActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  pendingText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  workCard: { padding: 14 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  badgeLine: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
  workTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  workSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  locLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  locText: { fontSize: 12, color: colors.textMuted, flex: 1 },
  moneyGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  moneyCell: { flex: 1 },
  moneyLbl: { fontSize: 10, color: colors.textMuted, fontWeight: '700' },
  moneyVal: { fontSize: 13, color: colors.text, fontWeight: '800', marginTop: 2 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dateText: { fontSize: 11, color: colors.textMuted },
  delBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  switchPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
  },
  switchPillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  switchText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  switchTextActive: { color: colors.accentText },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  twoCol: { flexDirection: 'row', gap: 8 },
  previewHead: { fontSize: 12, fontWeight: '800', color: colors.accent, marginBottom: 6 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  previewLbl: { fontSize: 12, color: colors.textSecondary },
  previewVal: { fontSize: 13, fontWeight: '800', color: colors.text },
  empWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  empChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  empChipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  empChipTextActive: { color: colors.accentText },
  matHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 8,
  },
  matCard: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
});
