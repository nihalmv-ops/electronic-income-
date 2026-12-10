import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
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
import {
  Archive,
  Camera,
  FileUp,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Share2,
  Tags,
  Trash2,
} from 'lucide-react-native';
import { Button } from '../src/components/ui/Button';
import { Card, KpiCard } from '../src/components/ui/Card';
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
  expenseService,
  type MobileReceiptFile,
} from '../src/services/expenseService';
import { workService } from '../src/services/workService';
import { colors, radius } from '../src/theme/colors';
import type {
  ExpenseCategoryItem,
  ExpenseRecord,
  ExpenseSummary,
} from '../src/types/expense.types';
import type { PaymentMethod } from '../src/types/income.types';
import type { WorkRecord } from '../src/types/work.types';
import {
  formatCurrency,
  formatDate,
  formatEnumLabel,
  makeIdempotencyKey,
  toIsoDateInput,
} from '../src/utils/formatters';

export default function ExpensesScreen() {
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [items, setItems] = useState<ExpenseRecord[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryItem[]>([]);
  const [works, setWorks] = useState<WorkRecord[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add Expense Modal
  const [formOpen, setFormOpen] = useState(false);
  const [category, setCategory] = useState('electrical_materials');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(toIsoDateInput());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [vendorName, setVendorName] = useState('');
  const [workId, setWorkId] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<MobileReceiptFile | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Category modal
  const [catOpen, setCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) setLoading(true);
      setError(null);
      try {
        const [sum, list, cats, wRes] = await Promise.all([
          expenseService.getSummary(),
          expenseService.list({
            search,
            status: statusFilter,
            category: categoryFilter,
            limit: 50,
          }),
          expenseService.listCategories(true),
          workService.list({ limit: 50 }),
        ]);
        setSummary(sum);
        setItems(list.items);
        setCategories(cats);
        setWorks(wRes.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load expenses.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, statusFilter, categoryFilter]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pickImageFromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Camera permission is required to photograph receipts.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setReceiptFile({
        uri: a.uri,
        name: a.fileName || `receipt-${Date.now()}.jpg`,
        mimeType: a.mimeType || 'image/jpeg',
      });
    }
  };

  const pickImageFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setReceiptFile({
        uri: a.uri,
        name: a.fileName || `receipt-${Date.now()}.jpg`,
        mimeType: a.mimeType || 'image/jpeg',
      });
    }
  };

  const pickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setReceiptFile({
        uri: a.uri,
        name: a.name,
        mimeType: a.mimeType || 'application/pdf',
      });
    }
  };

  const handleSaveExpense = async () => {
    setFormError(null);
    const num = Number(amount);
    if (!description.trim() || !num || num <= 0) {
      setFormError('Description and positive amount are required.');
      return;
    }
    setSaving(true);
    try {
      await expenseService.create({
        category,
        description: description.trim(),
        amount: num,
        expenseDate,
        paymentMethod,
        vendorName: vendorName.trim() || undefined,
        workId: workId || undefined,
        notes: notes.trim() || undefined,
        receiptFile,
        idempotencyKey: makeIdempotencyKey('exp'),
      });
      setFormOpen(false);
      setDescription('');
      setAmount('');
      setVendorName('');
      setWorkId('');
      setNotes('');
      setReceiptFile(null);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    setCatSaving(true);
    try {
      await expenseService.createCategory({ name: newCatName.trim() });
      setNewCatName('');
      await loadAll();
    } catch (err) {
      Alert.alert('Category Error', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setCatSaving(false);
    }
  };

  const handleArchiveToggle = async (item: ExpenseRecord) => {
    try {
      if (item.isArchived) {
        await expenseService.restore(item._id);
      } else {
        await expenseService.archive(item._id);
      }
      await loadAll();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handlePermanentDelete = async (force: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await expenseService.deletePermanent(deleteTarget._id, force);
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
                <KpiCard label="Today" value={formatCurrency(summary.todayExpenses)} tone="danger" />
                <KpiCard label="Weekly" value={formatCurrency(summary.weeklyExpenses)} tone="yellow" />
                <KpiCard label="Monthly" value={formatCurrency(summary.monthlyExpenses)} tone="danger" />
                <KpiCard label="Yearly" value={formatCurrency(summary.yearlyExpenses)} tone="neutral" />
              </View>
            ) : null}

            <View style={styles.searchRow}>
              <View style={{ flex: 1 }}>
                <TextInputField
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search description, vendor, ID..."
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <Button
                title="Add"
                icon={<Plus size={16} color={colors.accentText} />}
                onPress={() => setFormOpen(true)}
                style={{ paddingHorizontal: 14, paddingVertical: 11 }}
              />
              <Button
                title="Tags"
                variant="secondary"
                icon={<Tags size={15} color={colors.accent} />}
                onPress={() => setCatOpen(true)}
                style={{ paddingHorizontal: 12, paddingVertical: 11 }}
              />
            </View>

            <ChipFilter<'active' | 'archived' | 'all'>
              options={[
                { value: 'active', label: 'Active' },
                { value: 'archived', label: 'Archived' },
                { value: 'all', label: 'All' },
              ]}
              selected={statusFilter}
              onSelect={setStatusFilter}
            />

            <ChipFilter<string>
              options={[
                { value: 'all', label: 'All Categories' },
                ...categories
                  .filter((c) => c.isActive)
                  .map((c) => ({ value: c.slug, label: c.name })),
              ]}
              selected={categoryFilter}
              onSelect={setCategoryFilter}
            />

            {error ? <ErrorBanner message={error} onRetry={() => loadAll()} /> : null}
            {loading && items.length === 0 ? <LoadingState message="Loading expenses..." /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? <EmptyState title="No expenses found" message="Add a business expense." /> : undefined
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.topRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.badges}>
                  <StatusBadge label={item.expenseId} tone="yellow" />
                  <StatusBadge label={item.categoryName} tone="info" />
                  {item.isArchived ? <StatusBadge label="Archived" tone="neutral" /> : null}
                </View>
                <Text style={styles.title}>{item.description || item.title}</Text>
                <Text style={styles.meta}>
                  {formatDate(item.expenseDate)} • {formatEnumLabel(item.paymentMethod)}
                  {item.vendorName ? ` • ${item.vendorName}` : ''}
                </Text>
                {item.workId ? (
                  <Text style={styles.workTag}>
                    Work: {item.workId.workNumber} — {item.workId.title}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.amt}>-{formatCurrency(item.amount)}</Text>
            </View>

            <View style={styles.actions}>
              {item.receiptAttachment ? (
                <Button
                  title="Receipt"
                  compact
                  variant="outlineYellow"
                  icon={<Share2 size={13} color={colors.accent} />}
                  onPress={() =>
                    void expenseService.shareReceipt(
                      item._id,
                      item.receiptAttachment?.originalName,
                      item.receiptAttachment?.mimeType
                    )
                  }
                />
              ) : null}
              <TouchableOpacity
                onPress={() => handleArchiveToggle(item)}
                style={styles.iconBtn}
              >
                {item.isArchived ? (
                  <RotateCcw size={15} color={colors.success} />
                ) : (
                  <Archive size={15} color={colors.warning} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setDeleteTarget(item)}
                style={styles.iconBtn}
              >
                <Trash2 size={15} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </Card>
        )}
      />

      {/* Add Expense Modal */}
      <ModalSheet
        visible={formOpen}
        title="Add Business Expense"
        subtitle="Supports camera, gallery, and PDF receipts"
        onClose={() => setFormOpen(false)}
        footer={<Button title="Save Expense" loading={saving} onPress={handleSaveExpense} />}
      >
        {formError ? <ErrorBanner message={formError} /> : null}

        <Text style={styles.fieldLbl}>Category *</Text>
        <ChipFilter<string>
          options={categories
            .filter((c) => c.isActive)
            .map((c) => ({ value: c.slug, label: c.name }))}
          selected={category}
          onSelect={setCategory}
        />

        <TextInputField
          label="Description *"
          value={description}
          onChangeText={setDescription}
          placeholder="Copper wire, MCBs, petrol..."
          containerStyle={{ marginTop: 10 }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInputField
            label="Amount (₹) *"
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            containerStyle={{ flex: 1 }}
          />
          <TextInputField
            label="Date"
            value={expenseDate}
            onChangeText={setExpenseDate}
            containerStyle={{ flex: 1 }}
          />
        </View>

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
          label="Vendor Name"
          value={vendorName}
          onChangeText={setVendorName}
          containerStyle={{ marginTop: 10 }}
        />

        <Text style={styles.fieldLbl}>Link to Repair Work (Optional)</Text>
        <ChipFilter<string>
          options={[
            { value: '', label: 'None (General)' },
            ...works.map((w) => ({ value: w._id, label: `${w.workNumber}: ${w.title}` })),
          ]}
          selected={workId}
          onSelect={setWorkId}
        />

        <Text style={[styles.fieldLbl, { marginTop: 12 }]}>Receipt Attachment (Optional)</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <Button
            title="Camera"
            compact
            variant="secondary"
            icon={<Camera size={14} color={colors.accent} />}
            onPress={pickImageFromCamera}
            style={{ flex: 1 }}
          />
          <Button
            title="Gallery"
            compact
            variant="secondary"
            icon={<ImageIcon size={14} color={colors.accent} />}
            onPress={pickImageFromGallery}
            style={{ flex: 1 }}
          />
          <Button
            title="PDF/File"
            compact
            variant="secondary"
            icon={<FileUp size={14} color={colors.accent} />}
            onPress={pickDocument}
            style={{ flex: 1 }}
          />
        </View>
        {receiptFile ? (
          <Text style={styles.attachedText}>
            Attached: {receiptFile.name}
          </Text>
        ) : null}

        <TextInputField label="Notes" value={notes} onChangeText={setNotes} />
      </ModalSheet>

      {/* Categories Modal */}
      <ModalSheet
        visible={catOpen}
        title="Expense Categories"
        onClose={() => setCatOpen(false)}
      >
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <TextInputField
              label="New Category Name"
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder="e.g., Inverter Batteries"
            />
          </View>
          <Button
            title="Add"
            loading={catSaving}
            onPress={handleAddCategory}
            style={{ marginTop: 22 }}
          />
        </View>
        {categories.map((cat) => (
          <View key={cat._id} style={styles.catRow}>
            <Text style={styles.catName}>{cat.name}</Text>
            <StatusBadge
              label={cat.isDefault ? 'Default' : 'Custom'}
              tone={cat.isDefault ? 'neutral' : 'yellow'}
            />
          </View>
        ))}
      </ModalSheet>

      <DeleteConfirmModal
        visible={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.expenseId || 'Expense'}?`}
        description="Permanently deletes this expense entry."
        forceLabel="Force delete even if linked to salary payout"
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
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  meta: { fontSize: 11, color: colors.textSecondary, marginTop: 3 },
  workTag: { fontSize: 11, color: colors.accent, marginTop: 3, fontWeight: '600' },
  amt: { fontSize: 16, fontWeight: '900', color: colors.danger },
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
  attachedText: { color: colors.success, fontSize: 12, fontWeight: '700', marginBottom: 10 },
  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  catName: { color: colors.text, fontSize: 14, fontWeight: '700' },
});
