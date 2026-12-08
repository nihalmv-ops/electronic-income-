import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, roundCurrency } from '../utils/money';
import { getNextSequence } from './counter.model';
import type { SalaryType } from './employee.model';

export type SalaryRecordStatus = 'generated' | 'partially_paid' | 'paid';
export type AbsentDeductionMode = 'prorata' | 'none';

export interface ISalaryRulesSnapshot {
  paidLeaveLimit: number;
  weeklyOffPaid: boolean;
  halfDayWeight: number;
  absentDeductionMode: AbsentDeductionMode;
  overtimeHourlyRate: number;
}

export interface ISalaryAttendanceBreakdown {
  daysInMonth: number;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  weeklyOffDays: number;
  absentDays: number;
  unpaidLeaveDays: number;
  eligiblePaidDays: number;
  overtimeHours: number;
}

export interface ISalaryRecordAuditEntry {
  _id?: Types.ObjectId;
  action: 'generated' | 'adjusted' | 'payment_recorded' | 'payment_cancelled';
  previousEarnedSalary?: number;
  newEarnedSalary?: number;
  amountDelta?: number;
  reason?: string;
  performedBy?: Types.ObjectId;
  performedAt: Date;
}

export interface ISalaryRecord {
  salaryId: string;
  employeeId: Types.ObjectId;
  salaryMonth: string; // YYYY-MM
  salaryType: SalaryType;
  baseSalaryRate: number;
  rulesSnapshot: ISalaryRulesSnapshot;
  attendanceBreakdown: ISalaryAttendanceBreakdown;
  grossBaseSalary: number;
  overtimePay: number;
  bonusAdjustment: number;
  attendanceDeduction: number;
  penaltyDeduction: number;
  earnedSalary: number;
  paidAmount: number;
  pendingAmount: number;
  status: SalaryRecordStatus;
  adjustmentReason?: string;
  notes?: string;
  generatedBy?: Types.ObjectId;
  auditHistory: ISalaryRecordAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export type SalaryRecordDocument = HydratedDocument<ISalaryRecord>;
export type SalaryRecordModel = Model<ISalaryRecord>;

const rulesSnapshotSchema = new Schema<ISalaryRulesSnapshot>(
  {
    paidLeaveLimit: { type: Number, required: true, min: 0, max: 31, default: 2 },
    weeklyOffPaid: { type: Boolean, required: true, default: true },
    halfDayWeight: { type: Number, required: true, min: 0, max: 1, default: 0.5 },
    absentDeductionMode: {
      type: String,
      enum: ['prorata', 'none'],
      required: true,
      default: 'prorata',
    },
    overtimeHourlyRate: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const attendanceBreakdownSchema = new Schema<ISalaryAttendanceBreakdown>(
  {
    daysInMonth: { type: Number, required: true, min: 28, max: 31 },
    presentDays: { type: Number, required: true, min: 0, default: 0 },
    halfDays: { type: Number, required: true, min: 0, default: 0 },
    paidLeaveDays: { type: Number, required: true, min: 0, default: 0 },
    weeklyOffDays: { type: Number, required: true, min: 0, default: 0 },
    absentDays: { type: Number, required: true, min: 0, default: 0 },
    unpaidLeaveDays: { type: Number, required: true, min: 0, default: 0 },
    eligiblePaidDays: { type: Number, required: true, min: 0, default: 0 },
    overtimeHours: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const salaryRecordAuditSchema = new Schema<ISalaryRecordAuditEntry>(
  {
    action: {
      type: String,
      enum: ['generated', 'adjusted', 'payment_recorded', 'payment_cancelled'],
      required: true,
    },
    previousEarnedSalary: Number,
    newEarnedSalary: Number,
    amountDelta: Number,
    reason: { type: String, trim: true, maxlength: 500 },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    performedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: true }
);

const salaryRecordSchema = new Schema<ISalaryRecord, SalaryRecordModel>(
  {
    salaryId: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [24, 'Salary record ID cannot exceed 24 characters'],
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
      index: true,
    },
    salaryMonth: {
      type: String,
      required: [true, 'Salary month (YYYY-MM) is required'],
      trim: true,
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, 'Salary month must follow YYYY-MM format'],
      index: true,
    },
    salaryType: {
      type: String,
      enum: ['monthly', 'daily'],
      required: true,
    },
    baseSalaryRate: {
      type: Number,
      required: true,
      min: [0, 'Base salary rate cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Base salary rate must be non-negative',
      },
    },
    rulesSnapshot: {
      type: rulesSnapshotSchema,
      required: true,
    },
    attendanceBreakdown: {
      type: attendanceBreakdownSchema,
      required: true,
    },
    grossBaseSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    overtimePay: {
      type: Number,
      default: 0,
      min: 0,
    },
    bonusAdjustment: {
      type: Number,
      default: 0,
      min: 0,
    },
    attendanceDeduction: {
      type: Number,
      default: 0,
      min: 0,
    },
    penaltyDeduction: {
      type: Number,
      default: 0,
      min: 0,
    },
    earnedSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingAmount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['generated', 'partially_paid', 'paid'],
      default: 'generated',
      index: true,
    },
    adjustmentReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Adjustment reason cannot exceed 500 characters'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    generatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    auditHistory: {
      type: [salaryRecordAuditSchema],
      default: [],
    },
  },
  {
    collection: 'salary_records',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

salaryRecordSchema.index({ employeeId: 1, salaryMonth: 1 }, { unique: true });

salaryRecordSchema.pre('validate', function syncSalaryRecordNumbers(next) {
  this.grossBaseSalary = roundCurrency(this.grossBaseSalary ?? 0);
  this.overtimePay = roundCurrency(this.overtimePay ?? 0);
  this.bonusAdjustment = roundCurrency(this.bonusAdjustment ?? 0);
  this.attendanceDeduction = roundCurrency(this.attendanceDeduction ?? 0);
  this.penaltyDeduction = roundCurrency(this.penaltyDeduction ?? 0);

  const rawEarned = roundCurrency(
    this.grossBaseSalary +
      this.overtimePay +
      this.bonusAdjustment -
      this.attendanceDeduction -
      this.penaltyDeduction
  );
  this.earnedSalary = rawEarned < 0 ? 0 : rawEarned;
  this.paidAmount = roundCurrency(this.paidAmount ?? 0);
  const diff = roundCurrency(this.earnedSalary - this.paidAmount);
  this.pendingAmount = diff > 0 ? diff : 0;

  if (this.paidAmount >= this.earnedSalary && (this.earnedSalary > 0 || this.paidAmount > 0)) {
    this.status = 'paid';
  } else if (this.paidAmount > 0) {
    this.status = 'partially_paid';
  } else {
    this.status = 'generated';
  }

  return next();
});

salaryRecordSchema.pre('save', async function assignSalaryRecordId(next) {
  if (!this.salaryId) {
    const seq = await getNextSequence('salary_record');
    this.salaryId = `SLR-${String(seq).padStart(4, '0')}`;
  }
  return next();
});

export const SalaryRecord = mongoose.model<ISalaryRecord, SalaryRecordModel>(
  'SalaryRecord',
  salaryRecordSchema
);
