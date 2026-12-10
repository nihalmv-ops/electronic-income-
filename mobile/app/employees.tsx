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
import { Edit3, Eye, Phone, Plus, Power, Trash2 } from 'lucide-react-native';
import { Button } from '../src/components/ui/Button';
import { Card } from '../src/components/ui/Card';
import {
  ChipFilter,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from '../src/components/ui/Common';
import { DeleteConfirmModal } from '../src/components/ui/DeleteConfirmModal';
import { ModalSheet } from '../src/components/ui/ModalSheet';
import { TextInputField } from '../src/components/ui/TextInputField';
import {
  type CreateEmployeePayload,
  employeeService,
} from '../src/services/employeeService';
import { colors, radius } from '../src/theme/colors';
import type { EmployeeListItem } from '../src/types/payroll.types';
import { formatCurrency, formatDate, formatEnumLabel, toIsoDateInput } from '../src/utils/formatters';

export default function EmployeesScreen() {
  const router = useRouter();
  const [items, setItems] = useState<EmployeeListItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [salaryFilter, setSalaryFilter] = useState<'all' | 'monthly' | 'daily'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeListItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    role: 'electrician' as CreateEmployeePayload['role'],
    salaryType: 'monthly' as 'monthly' | 'daily',
    baseSalary: '',
    joiningDate: toIsoDateInput(),
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<EmployeeListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEmployees = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const list = await employeeService.list({
          status: statusFilter,
          salaryType: salaryFilter,
          search,
        });
        setItems(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load employees.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, salaryFilter, search]
  );

  useFocusEffect(
    useCallback(() => {
      void loadEmployees();
    }, [loadEmployees])
  );

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      name: '',
      phone: '',
      address: '',
      role: 'electrician',
      salaryType: 'monthly',
      baseSalary: '',
      joiningDate: toIsoDateInput(),
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (emp: EmployeeListItem) => {
    setEditing(emp);
    setFormError(null);
    setForm({
      name: emp.name,
      phone: emp.phone,
      address: emp.address || '',
      role: emp.role,
      salaryType: emp.salaryType,
      baseSalary: String(emp.baseSalary || ''),
      joiningDate: emp.joiningDate ? emp.joiningDate.slice(0, 10) : toIsoDateInput(),
      notes: emp.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    const rate = Number(form.baseSalary);
    if (!form.name.trim() || !form.phone.trim() || !rate || rate <= 0) {
      setFormError('Name, phone number, and positive salary/daily wage rate are required.');
      return;
    }
    setSaving(true);
    try {
      const payload: CreateEmployeePayload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim() || undefined,
        role: form.role,
        salaryType: form.salaryType,
        baseSalary: rate,
        monthlySalary: form.salaryType === 'monthly' ? rate : 0,
        dailyWage: form.salaryType === 'daily' ? rate : 0,
        joiningDate: form.joiningDate,
        notes: form.notes.trim() || undefined,
      };
      if (editing) {
        await employeeService.update(editing._id, payload);
      } else {
        await employeeService.create(payload);
      }
      setFormOpen(false);
      await loadEmployees();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (emp: EmployeeListItem) => {
    try {
      await employeeService.updateStatus(emp._id, !emp.isActive);
      await loadEmployees();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDelete = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await employeeService.delete(deleteTarget._id, force);
      setDeleteTarget(null);
      await loadEmployees();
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
              void loadEmployees(true);
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 8 }}>
            <View style={styles.searchRow}>
              <View style={{ flex: 1 }}>
                <TextInputField
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search staff name, phone, code..."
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

            <ChipFilter<'active' | 'inactive' | 'all'>
              options={[
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
                { value: 'all', label: 'All Staff' },
              ]}
              selected={statusFilter}
              onSelect={setStatusFilter}
            />

            <ChipFilter<'all' | 'monthly' | 'daily'>
              options={[
                { value: 'all', label: 'All Pay Types' },
                { value: 'monthly', label: 'Monthly Salary' },
                { value: 'daily', label: 'Daily Wage' },
              ]}
              selected={salaryFilter}
              onSelect={setSalaryFilter}
            />

            {error ? <ErrorBanner message={error} onRetry={() => loadEmployees()} /> : null}
            {loading && items.length === 0 ? <LoadingState message="Loading staff..." /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? <EmptyState title="No employees found" message="Add your first technician." /> : undefined
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <TouchableOpacity onPress={() => router.push(`/employee/${item._id}`)}>
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.badges}>
                    <StatusBadge label={item.employeeCode} tone="yellow" />
                    <StatusBadge label={formatEnumLabel(item.role)} tone="info" />
                    <StatusBadge
                      label={item.isActive ? 'Active' : 'Inactive'}
                      tone={item.isActive ? 'success' : 'neutral'}
                    />
                  </View>
                  <Text style={styles.name}>{item.name}</Text>
                  <View style={styles.metaLine}>
                    <Phone size={12} color={colors.textSecondary} />
                    <Text style={styles.metaText}>{item.phone}</Text>
                    <Text style={styles.metaText}>
                      • {item.salaryType === 'monthly' ? 'Monthly' : 'Daily'}:{' '}
                      {formatCurrency(item.baseSalary)}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statCell}>
                  <Text style={styles.statLbl}>Works Done</Text>
                  <Text style={styles.statVal}>
                    {item.completedWorksCount ?? 0} / {item.assignedWorksCount ?? 0}
                  </Text>
                </View>
                <View style={styles.statCell}>
                  <Text style={styles.statLbl}>Days (Month)</Text>
                  <Text style={styles.statVal}>{item.workedDaysThisMonth ?? 0}</Text>
                </View>
                <View style={styles.statCell}>
                  <Text style={styles.statLbl}>Pending Pay</Text>
                  <Text
                    style={[
                      styles.statVal,
                      { color: (item.pendingSalary ?? 0) > 0 ? colors.accent : colors.success },
                    ]}
                  >
                    {formatCurrency(item.pendingSalary ?? 0)}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.actions}>
              <Text style={styles.joinText}>Joined {formatDate(item.joiningDate)}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => router.push(`/employee/${item._id}`)}
                  style={styles.iconBtn}
                >
                  <Eye size={15} color={colors.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openEdit(item)} style={styles.iconBtn}>
                  <Edit3 size={15} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleToggleActive(item)} style={styles.iconBtn}>
                  <Power size={15} color={item.isActive ? colors.warning : colors.success} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setDeleteTarget(item)} style={styles.iconBtn}>
                  <Trash2 size={15} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          </Card>
        )}
      />

      {/* Add / Edit Modal */}
      <ModalSheet
        visible={formOpen}
        title={editing ? `Edit ${editing.name}` : 'New Employee'}
        onClose={() => setFormOpen(false)}
        footer={
          <Button
            title={editing ? 'Update Employee' : 'Register Employee'}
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
        />
        <TextInputField
          label="Phone Number *"
          value={form.phone}
          onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
          keyboardType="phone-pad"
        />

        <Text style={styles.fieldLbl}>Role</Text>
        <ChipFilter<CreateEmployeePayload['role']>
          options={[
            { value: 'electrician', label: 'Electrician' },
            { value: 'senior_electrician', label: 'Senior Elec.' },
            { value: 'technician', label: 'Technician' },
            { value: 'helper', label: 'Helper' },
          ]}
          selected={form.role}
          onSelect={(r) => setForm((f) => ({ ...f, role: r }))}
        />

        <Text style={[styles.fieldLbl, { marginTop: 10 }]}>Salary Structure</Text>
        <ChipFilter<'monthly' | 'daily'>
          options={[
            { value: 'monthly', label: 'Monthly Salary' },
            { value: 'daily', label: 'Daily Wage' },
          ]}
          selected={form.salaryType}
          onSelect={(s) => setForm((f) => ({ ...f, salaryType: s }))}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TextInputField
            label={form.salaryType === 'monthly' ? 'Monthly Salary (₹) *' : 'Daily Wage (₹) *'}
            value={form.baseSalary}
            onChangeText={(v) => setForm((f) => ({ ...f, baseSalary: v }))}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Joining Date"
            value={form.joiningDate}
            onChangeText={(v) => setForm((f) => ({ ...f, joiningDate: v }))}
            containerStyle={{ flex: 1 }}
          />
        </View>

        <TextInputField
          label="Address"
          value={form.address}
          onChangeText={(v) => setForm((f) => ({ ...f, address: v }))}
        />
        <TextInputField
          label="Notes"
          value={form.notes}
          onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
        />
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name || 'Employee'}?`}
        description="Removes employee permanently. Force delete removes attendance and salary records too."
        forceLabel="Force delete attendance & payroll history"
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
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  card: { padding: 14 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between' },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  metaText: { fontSize: 12, color: colors.textSecondary },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statCell: { flex: 1 },
  statLbl: { fontSize: 10, color: colors.textMuted, fontWeight: '700' },
  statVal: { fontSize: 13, color: colors.text, fontWeight: '800', marginTop: 2 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  joinText: { fontSize: 11, color: colors.textMuted },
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
});
