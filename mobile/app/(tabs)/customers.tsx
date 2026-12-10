import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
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
  Archive,
  Edit3,
  Eye,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from '../../src/components/ui/Common';
import { DeleteConfirmModal } from '../../src/components/ui/DeleteConfirmModal';
import { ModalSheet } from '../../src/components/ui/ModalSheet';
import { TextInputField } from '../../src/components/ui/TextInputField';
import { customerService } from '../../src/services/customerService';
import { colors, radius } from '../../src/theme/colors';
import type {
  CreateCustomerPayload,
  CustomerListItem,
  CustomerStatusFilter,
} from '../../src/types/customer.types';
import { formatCurrency, formatDate } from '../../src/utils/formatters';

export default function CustomersScreen() {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [totals, setTotals] = useState({ totalBilled: 0, totalPaid: 0, totalPending: 0 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CustomerStatusFilter>('active');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [locationFilter, setLocationFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerListItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<CreateCustomerPayload>({
    name: '',
    phone: '',
    alternatePhone: '',
    email: '',
    address: '',
    location: '',
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<CustomerListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCustomers = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const res = await customerService.list({
          search,
          status,
          pendingOnly,
          location: locationFilter || undefined,
          limit: 50,
        });
        setCustomers(res.items);
        setLocations(res.filters.locations || []);
        if (res.filters.totals) {
          setTotals(res.filters.totals);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load customers.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, status, pendingOnly, locationFilter]
  );

  useFocusEffect(
    useCallback(() => {
      void fetchCustomers();
    }, [fetchCustomers])
  );

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      name: '',
      phone: '',
      alternatePhone: '',
      email: '',
      address: '',
      location: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (item: CustomerListItem) => {
    setEditing(item);
    setFormError(null);
    setForm({
      name: item.name,
      phone: item.phone,
      alternatePhone: item.alternatePhone || '',
      email: item.email || '',
      address: item.address,
      location: item.location,
      notes: item.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    if (!form.name.trim() || !form.phone.trim() || !form.address.trim() || !form.location.trim()) {
      setFormError('Full name, phone number, address, and place/location are required.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await customerService.update(editing._id, form);
      } else {
        await customerService.create(form);
      }
      setFormOpen(false);
      await fetchCustomers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (item: CustomerListItem) => {
    try {
      if (item.isArchived) {
        await customerService.restore(item._id);
      } else {
        await customerService.archive(item._id);
      }
      await fetchCustomers();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handlePermanentDelete = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await customerService.deletePermanent(deleteTarget._id, force);
      setDeleteTarget(null);
      await fetchCustomers();
    } catch (err) {
      Alert.alert('Delete Blocked', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={customers}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchCustomers(true);
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 8 }}>
            {/* Top summary */}
            <View style={styles.summaryRow}>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryLbl}>Total Amount</Text>
                <Text style={styles.summaryVal}>{formatCurrency(totals.totalBilled)}</Text>
              </View>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryLbl}>Received</Text>
                <Text style={[styles.summaryVal, { color: colors.success }]}>
                  {formatCurrency(totals.totalPaid)}
                </Text>
              </View>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryLbl}>Pending</Text>
                <Text style={[styles.summaryVal, { color: colors.accent }]}>
                  {formatCurrency(totals.totalPending)}
                </Text>
              </View>
            </View>

            {/* Search & Add */}
            <View style={styles.searchRow}>
              <View style={{ flex: 1 }}>
                <TextInputField
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search name, phone, ID..."
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <Button
                title="Add"
                icon={<Plus size={16} color={colors.accentText} />}
                onPress={openCreate}
                style={{ paddingHorizontal: 14, paddingVertical: 11 }}
              />
            </View>

            {/* Status & Pending Filters */}
            <ChipFilter<CustomerStatusFilter>
              options={[
                { value: 'active', label: 'Active' },
                { value: 'archived', label: 'Archived' },
                { value: 'all', label: 'All' },
              ]}
              selected={status}
              onSelect={setStatus}
            />

            <View style={styles.toggleRow}>
              <TouchableOpacity
                onPress={() => setPendingOnly((p) => !p)}
                style={[styles.filterPill, pendingOnly && styles.filterPillActive]}
              >
                <Text style={[styles.filterText, pendingOnly && styles.filterTextActive]}>
                  Pending Balance Only
                </Text>
              </TouchableOpacity>
              {locations.length > 0 ? (
                <ChipFilter<string>
                  options={[
                    { value: '', label: 'All Places' },
                    ...locations.map((loc) => ({ value: loc, label: loc })),
                  ]}
                  selected={locationFilter}
                  onSelect={setLocationFilter}
                />
              ) : null}
            </View>

            {error ? <ErrorBanner message={error} onRetry={() => fetchCustomers()} /> : null}
            {loading && customers.length === 0 ? <LoadingState message="Loading customers..." /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              title="No customers found"
              message="Add a customer or clear search filters."
              action={<Button title="Add Customer" compact onPress={openCreate} />}
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <Card style={styles.customerCard}>
            <TouchableOpacity onPress={() => router.push(`/customer/${item._id}`)}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.custName}>{item.name}</Text>
                    <StatusBadge label={item.customerId} tone="yellow" />
                    {item.isArchived ? <StatusBadge label="Archived" tone="neutral" /> : null}
                  </View>
                  <View style={styles.metaRow}>
                    <Phone size={12} color={colors.textSecondary} />
                    <Text style={styles.metaText}>{item.phone}</Text>
                    <MapPin size={12} color={colors.accent} />
                    <Text style={styles.metaText}>{item.location}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.moneyGrid}>
                <View style={styles.moneyCell}>
                  <Text style={styles.moneyLbl}>Total Amount</Text>
                  <Text style={styles.moneyVal}>{formatCurrency(item.totalBilled)}</Text>
                </View>
                <View style={styles.moneyCell}>
                  <Text style={styles.moneyLbl}>Paid</Text>
                  <Text style={[styles.moneyVal, { color: colors.success }]}>
                    {formatCurrency(item.totalPaid)}
                  </Text>
                </View>
                <View style={styles.moneyCell}>
                  <Text style={styles.moneyLbl}>Pending</Text>
                  <Text
                    style={[
                      styles.moneyVal,
                      { color: item.pendingPayment > 0 ? colors.danger : colors.textSecondary },
                    ]}
                  >
                    {formatCurrency(item.pendingPayment)}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.actionsRow}>
              <Text style={styles.worksMeta}>
                {item.totalWorks} works • {formatDate(item.registrationDate)}
              </Text>
              <View style={styles.iconActions}>
                <TouchableOpacity
                  onPress={() => router.push(`/customer/${item._id}`)}
                  style={styles.iconBtn}
                >
                  <Eye size={16} color={colors.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openEdit(item)} style={styles.iconBtn}>
                  <Edit3 size={16} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleArchiveToggle(item)} style={styles.iconBtn}>
                  {item.isArchived ? (
                    <RotateCcw size={16} color={colors.success} />
                  ) : (
                    <Archive size={16} color={colors.warning} />
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setDeleteTarget(item)} style={styles.iconBtn}>
                  <Trash2 size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          </Card>
        )}
      />

      {/* Add / Edit Modal */}
      <ModalSheet
        visible={formOpen}
        title={editing ? `Edit ${editing.name}` : 'New Customer'}
        subtitle="Manual admin registration (ID & date auto-generated)"
        onClose={() => setFormOpen(false)}
        footer={
          <Button
            title={editing ? 'Save Changes' : 'Register Customer'}
            loading={saving}
            onPress={handleSave}
          />
        }
      >
        {formError ? <ErrorBanner message={formError} /> : null}
        <TextInputField
          label="Full Name *"
          value={form.name}
          onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
          placeholder="Customer full name"
        />
        <TextInputField
          label="Phone Number *"
          value={form.phone}
          onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
          keyboardType="phone-pad"
          placeholder="10-digit mobile"
        />
        <TextInputField
          label="Alternate Phone (Optional)"
          value={form.alternatePhone}
          onChangeText={(v) => setForm((f) => ({ ...f, alternatePhone: v }))}
          keyboardType="phone-pad"
        />
        <TextInputField
          label="Place / Location *"
          value={form.location}
          onChangeText={(v) => setForm((f) => ({ ...f, location: v }))}
          placeholder="Area / Town"
        />
        <TextInputField
          label="Full Address *"
          value={form.address}
          onChangeText={(v) => setForm((f) => ({ ...f, address: v }))}
          multiline
          placeholder="House name, street, landmark"
        />
        <TextInputField
          label="Notes"
          value={form.notes}
          onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
          multiline
          placeholder="Optional service notes"
        />
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name || 'Customer'}?`}
        description="Permanently remove this customer. Enable force delete to also remove linked works and payment history."
        forceLabel="Force delete linked works & payments"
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
  summaryRow: { flexDirection: 'row', gap: 8 },
  summaryPill: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
  },
  summaryLbl: { fontSize: 10, color: colors.textSecondary, fontWeight: '700', textTransform: 'uppercase' },
  summaryVal: { fontSize: 14, color: colors.text, fontWeight: '800', marginTop: 2 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  filterPillActive: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  filterText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  filterTextActive: { color: colors.accent },
  customerCard: { padding: 14 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  custName: { fontSize: 16, fontWeight: '800', color: colors.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  metaText: { fontSize: 12, color: colors.textSecondary, marginRight: 6 },
  moneyGrid: {
    flexDirection: 'row',
    gap: 8,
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
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  worksMeta: { fontSize: 11, color: colors.textMuted },
  iconActions: { flexDirection: 'row', gap: 8 },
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
});
