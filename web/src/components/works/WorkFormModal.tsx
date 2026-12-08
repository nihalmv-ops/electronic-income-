import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Hash,
  Info,
  Package,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { employeeService } from '../../services/employeeService';
import { workService } from '../../services/workService';
import type { CustomerListItem } from '../../types/customer.types';
import type {
  EmployeeSummary,
  WorkPriority,
  WorkRecord,
  WorkServiceType,
} from '../../types/work.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../utils/formatters';

interface WorkFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialWork?: WorkRecord | null;
  customers: CustomerListItem[];
  employees: EmployeeSummary[];
  onEmployeeCreated: (employee: EmployeeSummary) => void;
  onClose: () => void;
  onSaved: (work: WorkRecord) => void;
}

interface MaterialRowDraft {
  name: string;
  quantity: string;
  unitCost: string;
  customerCharge: string;
}

function toDateInputValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toDateTimeInputValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${mins}`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20';

export function WorkFormModal({
  isOpen,
  mode,
  initialWork,
  customers,
  employees,
  onEmployeeCreated,
  onClose,
  onSaved,
}: WorkFormModalProps) {
  const [customerId, setCustomerId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [serviceType, setServiceType] = useState<WorkServiceType>('wiring');
  const [priority, setPriority] = useState<WorkPriority>('medium');
  const [status, setStatus] = useState<
    'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
  >('new');
  const [locationAddress, setLocationAddress] = useState('');
  const [addressTouched, setAddressTouched] = useState(false);

  const [scheduledDate, setScheduledDate] = useState('');
  const [actualStartDate, setActualStartDate] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [workingDays, setWorkingDays] = useState('0');

  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<string[]>([]);
  const [materials, setMaterials] = useState<MaterialRowDraft[]>([]);
  const [manualMaterialCost, setManualMaterialCost] = useState('0');
  const [manualCustomerMaterialCharge, setManualCustomerMaterialCharge] = useState('0');
  const [laborCharge, setLaborCharge] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');

  const [showQuickEmployee, setShowQuickEmployee] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empRole, setEmpRole] = useState<
    'electrician' | 'senior_electrician' | 'helper' | 'technician'
  >('electrician');
  const [empSalaryType, setEmpSalaryType] = useState<'monthly' | 'daily'>('monthly');
  const [empBaseSalary, setEmpBaseSalary] = useState('15000');
  const [isAddingEmp, setIsAddingEmp] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setShowQuickEmployee(false);

    if (mode === 'edit' && initialWork) {
      setCustomerId(initialWork.customerId?._id ?? '');
      setTitle(initialWork.title);
      setDescription(initialWork.description ?? '');
      setServiceType(initialWork.serviceType);
      setPriority(initialWork.priority);
      setStatus(initialWork.status === 'pending' ? 'new' : initialWork.status);
      setLocationAddress(initialWork.locationAddress);
      setAddressTouched(true);
      setScheduledDate(toDateInputValue(initialWork.scheduledDate));
      setActualStartDate(toDateTimeInputValue(initialWork.actualStartDate));
      setCompletedDate(toDateTimeInputValue(initialWork.completedDate));
      setWorkingDays(String(initialWork.workingDays ?? 0));
      setAssignedEmployeeIds(initialWork.assignedEmployeeIds.map((e) => e._id));
      setMaterials(
        (initialWork.materials ?? []).map((m) => ({
          name: m.name,
          quantity: String(m.quantity),
          unitCost: String(m.unitCost),
          customerCharge: String(m.customerCharge),
        }))
      );
      setManualMaterialCost(String(initialWork.materialCost ?? 0));
      setManualCustomerMaterialCharge(String(initialWork.materialCustomerCharge ?? 0));
      setLaborCharge(String(initialWork.laborCharge ?? 0));
      setOtherCharges(String(initialWork.otherCharges ?? 0));
      setDiscount(String(initialWork.discount ?? 0));
      setNotes(initialWork.notes ?? '');
    } else {
      setCustomerId('');
      setTitle('');
      setDescription('');
      setServiceType('wiring');
      setPriority('medium');
      setStatus('new');
      setLocationAddress('');
      setAddressTouched(false);
      setScheduledDate('');
      setActualStartDate('');
      setCompletedDate('');
      setWorkingDays('0');
      setAssignedEmployeeIds([]);
      setMaterials([]);
      setManualMaterialCost('0');
      setManualCustomerMaterialCharge('0');
      setLaborCharge('0');
      setOtherCharges('0');
      setDiscount('0');
      setNotes('');
    }
  }, [isOpen, mode, initialWork]);

  function handleCustomerSelect(nextCustomerId: string) {
    setCustomerId(nextCustomerId);
    const chosen = customers.find((c) => c._id === nextCustomerId);
    if (chosen && (!addressTouched || !locationAddress.trim())) {
      setLocationAddress(chosen.address);
    }
  }

  function toggleEmployee(empId: string) {
    setAssignedEmployeeIds((prev) => {
      const next = prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId];
      if (mode === 'create') {
        if (next.length > 0 && status === 'new') {
          setStatus('assigned');
        } else if (next.length === 0 && status === 'assigned') {
          setStatus('new');
        }
      }
      return next;
    });
  }

  function addMaterialRow() {
    setMaterials((prev) => [
      ...prev,
      { name: '', quantity: '1', unitCost: '0', customerCharge: '0' },
    ]);
  }

  function updateMaterialRow(index: number, field: keyof MaterialRowDraft, value: string) {
    setMaterials((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function removeMaterialRow(index: number) {
    setMaterials((prev) => prev.filter((_, idx) => idx !== index));
  }

  const financialPreview = useMemo(() => {
    const hasRows = materials.length > 0;
    let computedCost = 0;
    let computedCustCharge = 0;

    if (hasRows) {
      for (const row of materials) {
        const qty = Number(row.quantity) || 0;
        const unitCost = Number(row.unitCost) || 0;
        const custCharge = Number(row.customerCharge) || 0;
        computedCost = roundMoney(computedCost + qty * unitCost);
        computedCustCharge = roundMoney(computedCustCharge + custCharge);
      }
    } else {
      computedCost = roundMoney(Number(manualMaterialCost) || 0);
      computedCustCharge = roundMoney(Number(manualCustomerMaterialCharge) || 0);
    }

    const labor = roundMoney(Number(laborCharge) || 0);
    const other = roundMoney(Number(otherCharges) || 0);
    const disc = roundMoney(Number(discount) || 0);
    const grossBill = roundMoney(computedCustCharge + labor + other);
    const totalBill = roundMoney(Math.max(0, grossBill - disc));

    return {
      hasRows,
      materialCost: computedCost,
      materialCustomerCharge: computedCustCharge,
      laborCharge: labor,
      otherCharges: other,
      discount: disc,
      grossBill,
      totalBill,
      invalidDiscount: disc > grossBill,
    };
  }, [
    materials,
    manualMaterialCost,
    manualCustomerMaterialCharge,
    laborCharge,
    otherCharges,
    discount,
  ]);

  async function handleQuickAddEmployee() {
    setErrorMessage(null);
    if (empName.trim().length < 2 || empPhone.trim().length < 7) {
      setErrorMessage('Enter technician name and valid phone number to add employee.');
      return;
    }

    setIsAddingEmp(true);
    try {
      const created = await employeeService.create({
        name: empName.trim(),
        phone: empPhone.trim(),
        role: empRole,
        salaryType: empSalaryType,
        baseSalary: Number(empBaseSalary) || 0,
      });
      onEmployeeCreated(created);
      setAssignedEmployeeIds((prev) => [...prev, created._id]);
      if (mode === 'create' && status === 'new') {
        setStatus('assigned');
      }
      setEmpName('');
      setEmpPhone('');
      setShowQuickEmployee(false);
    } catch (error) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Unable to add employee.');
    } finally {
      setIsAddingEmp(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!customerId) {
      setErrorMessage('Please select an existing customer.');
      return;
    }
    if (title.trim().length < 3) {
      setErrorMessage('Work title must be at least 3 characters.');
      return;
    }
    if (locationAddress.trim().length < 3) {
      setErrorMessage('Customer service address is required.');
      return;
    }
    if (financialPreview.invalidDiscount) {
      setErrorMessage('Discount cannot exceed total customer charges.');
      return;
    }

    for (let i = 0; i < materials.length; i += 1) {
      const row = materials[i];
      if (!row.name.trim()) {
        setErrorMessage(`Material row #${i + 1} requires a material name.`);
        return;
      }
      if (!(Number(row.quantity) > 0)) {
        setErrorMessage(`Material row #${i + 1} quantity must be greater than zero.`);
        return;
      }
      if (Number(row.unitCost) < 0 || Number(row.customerCharge) < 0) {
        setErrorMessage(`Material row #${i + 1} costs cannot be negative.`);
        return;
      }
    }

    if (actualStartDate && completedDate && new Date(completedDate) < new Date(actualStartDate)) {
      setErrorMessage('Completion date and time cannot be earlier than actual start date and time.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        customerId,
        title: title.trim(),
        description: description.trim() || undefined,
        serviceType,
        locationAddress: locationAddress.trim(),
        priority,
        status,
        scheduledDate: scheduledDate || undefined,
        actualStartDate: actualStartDate ? new Date(actualStartDate).toISOString() : undefined,
        completedDate: completedDate ? new Date(completedDate).toISOString() : undefined,
        workingDays: Number(workingDays) || 0,
        assignedEmployeeIds,
        materials: materials.map((m) => ({
          name: m.name.trim(),
          quantity: Number(m.quantity),
          unitCost: Number(m.unitCost) || 0,
          customerCharge: Number(m.customerCharge) || 0,
        })),
        materialCost: financialPreview.materialCost,
        materialCustomerCharge: financialPreview.materialCustomerCharge,
        laborCharge: financialPreview.laborCharge,
        otherCharges: financialPreview.otherCharges,
        discount: financialPreview.discount,
        notes: notes.trim() || undefined,
      };

      const response =
        mode === 'create'
          ? await workService.create(payload)
          : await workService.update(initialWork!._id, payload);

      onSaved(response.work);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to save repair work.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-modal-title"
    >
      <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-6 py-4">
          <div>
            <h2 id="work-modal-title" className="text-lg font-bold text-white">
              {mode === 'create' ? 'Register Electrical Repair Work' : 'Edit Repair Work'}
            </h2>
            <p className="text-xs text-zinc-400">
              {mode === 'create'
                ? 'Work ID is assigned automatically; payments are recorded separately.'
                : `Updating ${initialWork?.workNumber ?? ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close work form"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6" noValidate>
          {/* Metadata strip */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-yellow-400/25 bg-yellow-400/5 p-3.5 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <Hash className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase text-zinc-400">Work ID</p>
                <p className="font-mono text-xs font-bold text-yellow-300">
                  {mode === 'edit' && initialWork
                    ? initialWork.workNumber
                    : 'Auto-generated (WRK-XXXX)'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase text-zinc-400">
                  Registration Date
                </p>
                <p className="text-xs font-semibold text-white">
                  {mode === 'edit' && initialWork
                    ? formatDate(initialWork.registrationDate || initialWork.createdAt)
                    : formatDate(new Date())}
                </p>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Core Job Details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="work-customer"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Customer <span className="text-rose-400">*</span>
              </label>
              <select
                id="work-customer"
                required
                value={customerId}
                onChange={(e) => handleCustomerSelect(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select registered customer...</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.customerId} — {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="work-title" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Work Title <span className="text-rose-400">*</span>
              </label>
              <input
                id="work-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Main Distribution Board Replacement"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="work-service"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Service Type
              </label>
              <select
                id="work-service"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as WorkServiceType)}
                className={INPUT_CLASS}
              >
                {[
                  'wiring',
                  'appliance_repair',
                  'panel_upgrade',
                  'lighting',
                  'maintenance',
                  'emergency',
                  'installation',
                  'other',
                ].map((type) => (
                  <option key={type} value={type}>
                    {formatEnumLabel(type)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="work-status"
                  className="mb-1.5 block text-sm font-medium text-zinc-300"
                >
                  Work Status
                </label>
                <select
                  id="work-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value as
                        | 'new'
                        | 'assigned'
                        | 'in_progress'
                        | 'completed'
                        | 'cancelled'
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value="new">New</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="work-priority"
                  className="mb-1.5 block text-sm font-medium text-zinc-300"
                >
                  Priority
                </label>
                <select
                  id="work-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as WorkPriority)}
                  className={INPUT_CLASS}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="work-address"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Customer Service Address <span className="text-rose-400">*</span>
              </label>
              <input
                id="work-address"
                type="text"
                required
                value={locationAddress}
                onChange={(e) => {
                  setAddressTouched(true);
                  setLocationAddress(e.target.value);
                }}
                placeholder="Site address where electrical work will be performed"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="work-desc" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Work Description
              </label>
              <textarea
                id="work-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fault details, scope of repair, safety observations..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Date Tracking */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            <h3 className="mb-3 text-sm font-bold text-white">Date &amp; Duration Tracking</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="work-scheduled"
                  className="mb-1 block text-xs font-medium text-zinc-400"
                >
                  Scheduled Date
                </label>
                <input
                  id="work-scheduled"
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-yellow-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="work-start" className="mb-1 block text-xs font-medium text-zinc-400">
                  Actual Start Date &amp; Time
                </label>
                <input
                  id="work-start"
                  type="datetime-local"
                  value={actualStartDate}
                  onChange={(e) => setActualStartDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-yellow-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="work-end" className="mb-1 block text-xs font-medium text-zinc-400">
                  Completion Date &amp; Time
                </label>
                <input
                  id="work-end"
                  type="datetime-local"
                  value={completedDate}
                  onChange={(e) => setCompletedDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-yellow-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="work-days" className="mb-1 block text-xs font-medium text-zinc-400">
                  Working Days
                </label>
                <input
                  id="work-days"
                  type="number"
                  min={0}
                  step="0.5"
                  value={workingDays}
                  onChange={(e) => setWorkingDays(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-yellow-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Employee Assignment */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-yellow-400" />
                <h3 className="text-sm font-bold text-white">
                  Assign Employees ({assignedEmployeeIds.length} selected)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickEmployee((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-1 text-xs font-semibold text-yellow-300 hover:bg-yellow-400/20"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {showQuickEmployee ? 'Hide Quick Add' : 'Quick Add Technician'}
              </button>
            </div>

            {showQuickEmployee && (
              <div className="mb-4 grid grid-cols-1 gap-2.5 rounded-lg border border-yellow-400/30 bg-yellow-400/5 p-3 sm:grid-cols-5">
                <input
                  type="text"
                  placeholder="Technician name"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <input
                  type="tel"
                  placeholder="Phone number"
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <select
                  value={empRole}
                  onChange={(e) =>
                    setEmpRole(
                      e.target.value as
                        | 'electrician'
                        | 'senior_electrician'
                        | 'helper'
                        | 'technician'
                    )
                  }
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
                >
                  <option value="electrician">Electrician</option>
                  <option value="senior_electrician">Senior Electrician</option>
                  <option value="technician">Technician</option>
                  <option value="helper">Helper</option>
                </select>
                <div className="flex gap-1.5">
                  <select
                    value={empSalaryType}
                    onChange={(e) => setEmpSalaryType(e.target.value as 'monthly' | 'daily')}
                    className="w-1/2 rounded-md border border-zinc-700 bg-zinc-950 px-1.5 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="daily">Daily</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    placeholder="Pay"
                    value={empBaseSalary}
                    onChange={(e) => setEmpBaseSalary(e.target.value)}
                    className="w-1/2 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <button
                  type="button"
                  disabled={isAddingEmp}
                  onClick={() => void handleQuickAddEmployee()}
                  className="rounded-md bg-yellow-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-60"
                >
                  {isAddingEmp ? 'Adding...' : 'Save Staff'}
                </button>
              </div>
            )}

            {employees.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No active employees found yet. Use &ldquo;Quick Add Technician&rdquo; above to add
                staff.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {employees.map((emp) => {
                  const checked = assignedEmployeeIds.includes(emp._id);
                  return (
                    <label
                      key={emp._id}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                        checked
                          ? 'border-yellow-400 bg-yellow-400/10 text-yellow-200'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEmployee(emp._id)}
                        className="h-4 w-4 rounded border-zinc-600 accent-yellow-400"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{emp.name}</p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {emp.employeeCode} &bull; {formatEnumLabel(emp.role)}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Materials Used */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-yellow-400" />
                <h3 className="text-sm font-bold text-white">Materials Used</h3>
              </div>
              <button
                type="button"
                onClick={addMaterialRow}
                className="inline-flex items-center gap-1 rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Material
              </button>
            </div>

            {materials.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950 px-4 py-4 text-center text-xs text-zinc-500">
                No itemized materials added. You can add material rows or enter summary material
                amounts below.
              </p>
            ) : (
              <div className="space-y-2.5">
                <div className="hidden grid-cols-12 gap-2 text-[11px] font-semibold uppercase text-zinc-400 sm:grid">
                  <span className="col-span-4">Material Name</span>
                  <span className="col-span-2">Quantity</span>
                  <span className="col-span-2">Unit Cost</span>
                  <span className="col-span-3">Customer Charge</span>
                  <span className="col-span-1 text-right">Remove</span>
                </div>
                {materials.map((row, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-2 sm:grid-cols-12 sm:border-0 sm:bg-transparent sm:p-0"
                  >
                    <input
                      type="text"
                      placeholder="e.g. 2.5mm Copper Wire (Roll)"
                      value={row.name}
                      onChange={(e) => updateMaterialRow(index, 'name', e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 sm:col-span-4"
                    />
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="Qty"
                      value={row.quantity}
                      onChange={(e) => updateMaterialRow(index, 'quantity', e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 sm:col-span-2"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Unit Cost"
                      value={row.unitCost}
                      onChange={(e) => updateMaterialRow(index, 'unitCost', e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 sm:col-span-2"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Customer Charge"
                      value={row.customerCharge}
                      onChange={(e) => updateMaterialRow(index, 'customerCharge', e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 sm:col-span-3"
                    />
                    <button
                      type="button"
                      onClick={() => removeMaterialRow(index)}
                      aria-label="Remove material"
                      className="inline-flex items-center justify-center rounded-lg border border-zinc-700 p-1.5 text-rose-400 hover:bg-rose-500/10 sm:col-span-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Financial Charges & Bill Summary */}
          <div className="rounded-xl border border-yellow-400/25 bg-yellow-400/5 p-4">
            <h3 className="mb-3 text-sm font-bold text-yellow-300">
              Charges &amp; Customer Billing Calculation
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Material Cost (Internal)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={financialPreview.hasRows}
                  value={
                    financialPreview.hasRows
                      ? financialPreview.materialCost
                      : manualMaterialCost
                  }
                  onChange={(e) => setManualMaterialCost(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 disabled:bg-zinc-900 disabled:text-zinc-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Customer Material Charge
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={financialPreview.hasRows}
                  value={
                    financialPreview.hasRows
                      ? financialPreview.materialCustomerCharge
                      : manualCustomerMaterialCharge
                  }
                  onChange={(e) => setManualCustomerMaterialCharge(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 disabled:bg-zinc-900 disabled:text-zinc-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Labour Charge
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={laborCharge}
                  onChange={(e) => setLaborCharge(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Other Charges
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={otherCharges}
                  onChange={(e) => setOtherCharges(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Discount
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-yellow-400/20 pt-3">
              <div className="flex items-center gap-2 text-xs text-zinc-300">
                <Info className="h-4 w-4 text-yellow-400" />
                <span>
                  Bill = Material Customer Charge + Labour + Other Charges &minus; Discount.
                  Payments are recorded separately.
                </span>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold uppercase text-zinc-400">
                  Total Customer Bill
                </p>
                <p className="text-xl font-bold text-yellow-400">
                  {formatCurrency(financialPreview.totalBill)}
                </p>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="work-notes" className="mb-1.5 block text-sm font-medium text-zinc-300">
              Internal Notes
            </label>
            <textarea
              id="work-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warranty notes, follow-up instructions..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-60"
            >
              {isSubmitting
                ? 'Saving...'
                : mode === 'create'
                  ? 'Create Repair Work'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
