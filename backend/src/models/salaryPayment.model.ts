import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, roundCurrency } from '../utils/money';
import { getNextSequence } from './counter.model';
import type { PaymentMethod } from './income.model';

export type SalaryPaymentStatus = 'paid' | 'cancelled';
export type SalaryPaymentType = 'salary' | 'partial' | 'advance';

export interface ISalaryPaymentAuditEntry {
  _id?: Types.ObjectId;
  action: 'created' | 'cancelled';
  amount: number;
  reason?: string;
  performedBy?: Types.ObjectId;
  performedAt: Date;
}

export interface ISalaryPayment {
  paymentId: string;
  receiptNumber?: string;
  employeeId: Types.ObjectId;
  salaryRecordId?: Types.ObjectId;
  linkedExpenseId?: Types.ObjectId;
  paymentMonth: string; // Format: YYYY-MM
  paymentType: SalaryPaymentType;
  baseAmount: number;
  overtimeBonus: number;
  deductions: number;
  netAmount: number;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  idempotencyKey?: string;
  status: SalaryPaymentStatus;
  cancellationReason?: string;
  cancelledAt?: Date;
  notes?: string;
  auditHistory: ISalaryPaymentAuditEntry[];
  paidBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SalaryPaymentDocument = HydratedDocument<ISalaryPayment>;
export type SalaryPaymentModel = Model<ISalaryPayment>;

const salaryPaymentAuditSchema = new Schema<ISalaryPaymentAuditEntry>(
  {
    action: {
      type: String,
      enum: ['created', 'cancelled'],
      required: true,
    },
    amount: { type: Number, required: true },
    reason: { type: String, trim: true, maxlength: 500 },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    performedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: true }
);

const salaryPaymentSchema = new Schema<ISalaryPayment, SalaryPaymentModel>(
  {
    paymentId: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [24, 'Salary payment ID cannot exceed 24 characters'],
    },
    receiptNumber: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: [32, 'Receipt number cannot exceed 32 characters'],
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
      index: true,
    },
    salaryRecordId: {
      type: Schema.Types.ObjectId,
      ref: 'SalaryRecord',
      index: true,
    },
    linkedExpenseId: {
      type: Schema.Types.ObjectId,
      ref: 'Expense',
      index: true,
    },
    paymentMonth: {
      type: String,
      required: [true, 'Payment month (YYYY-MM) is required'],
      trim: true,
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, 'Payment month must follow YYYY-MM format'],
      index: true,
    },
    paymentType: {
      type: String,
      enum: ['salary', 'partial', 'advance'],
      default: 'salary',
      index: true,
    },
    baseAmount: {
      type: Number,
      required: [true, 'Base amount is required'],
      min: [0, 'Base amount cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Base amount must be a non-negative finite number',
      },
    },
    overtimeBonus: {
      type: Number,
      default: 0,
      min: [0, 'Overtime bonus cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Overtime bonus must be a non-negative finite number',
      },
    },
    deductions: {
      type: Number,
      default: 0,
      min: [0, 'Deductions cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Deductions must be a non-negative finite number',
      },
    },
    netAmount: {
      type: Number,
      required: true,
      min: [0, 'Net salary amount cannot be negative'],
    },
    paymentDate: {
      type: Date,
      required: [true, 'Payment date is required'],
      default: Date.now,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque'],
      required: [true, 'Payment method is required'],
    },
    transactionReference: {
      type: String,
      trim: true,
      maxlength: [100, 'Transaction reference cannot exceed 100 characters'],
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: [120, 'Idempotency key cannot exceed 120 characters'],
    },
    status: {
      type: String,
      enum: ['paid', 'cancelled'],
      default: 'paid',
      index: true,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Cancellation reason cannot exceed 500 characters'],
    },
    cancelledAt: {
      type: Date,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    auditHistory: {
      type: [salaryPaymentAuditSchema],
      default: [],
    },
    paidBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    collection: 'salary_payments',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate active full monthly salary payouts for the same employee in the same month
salaryPaymentSchema.index(
  { employeeId: 1, paymentMonth: 1 },
  { unique: true, partialFilterExpression: { status: 'paid', paymentType: 'salary' } }
);
salaryPaymentSchema.index({ receiptNumber: 1 }, { unique: true, sparse: true });
salaryPaymentSchema.index({ transactionReference: 1 }, { unique: true, sparse: true });
salaryPaymentSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

salaryPaymentSchema.pre('validate', function validateSalaryCalculation(next) {
  const base = roundCurrency(this.baseAmount ?? 0);
  const bonus = roundCurrency(this.overtimeBonus ?? 0);
  const deductions = roundCurrency(this.deductions ?? 0);

  this.baseAmount = base;
  this.overtimeBonus = bonus;
  this.deductions = deductions;

  if (this.transactionReference === '') {
    this.transactionReference = undefined;
  }
  if (this.idempotencyKey === '') {
    this.idempotencyKey = undefined;
  }

  const grossSalary = roundCurrency(base + bonus);
  if (grossSalary <= 0) {
    this.invalidate('baseAmount', 'Gross salary (baseAmount + overtimeBonus) must be greater than zero');
    return next();
  }

  if (deductions > grossSalary) {
    this.invalidate('deductions', 'Deductions cannot exceed baseAmount + overtimeBonus');
    return next();
  }

  this.netAmount = roundCurrency(grossSalary - deductions);
  return next();
});

salaryPaymentSchema.pre('save', async function assignSalaryPaymentIdentifiers(next) {
  if (!this.paymentId) {
    const seq = await getNextSequence('salary_payment');
    this.paymentId = `SAL-${String(seq).padStart(4, '0')}`;
  }
  if (this.status === 'paid' && !this.receiptNumber) {
    const recSeq = await getNextSequence('salary_receipt');
    this.receiptNumber = `SRP-${String(recSeq).padStart(4, '0')}`;
  }
  return next();
});

export const SalaryPayment = mongoose.model<ISalaryPayment, SalaryPaymentModel>(
  'SalaryPayment',
  salaryPaymentSchema
);
