import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, roundCurrency } from '../utils/money';
import type { PaymentMethod } from './income.model';

export type SalaryPaymentStatus = 'paid' | 'cancelled';

export interface ISalaryPayment {
  employeeId: Types.ObjectId;
  paymentMonth: string; // Format: YYYY-MM
  baseAmount: number;
  overtimeBonus: number;
  deductions: number;
  netAmount: number;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  idempotencyKey?: string;
  status: SalaryPaymentStatus;
  notes?: string;
  paidBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SalaryPaymentDocument = HydratedDocument<ISalaryPayment>;
export type SalaryPaymentModel = Model<ISalaryPayment>;

const salaryPaymentSchema = new Schema<ISalaryPayment, SalaryPaymentModel>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    paymentMonth: {
      type: String,
      required: [true, 'Payment month (YYYY-MM) is required'],
      trim: true,
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, 'Payment month must follow YYYY-MM format'],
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
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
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

// Prevent duplicate active salary payouts for the same employee in the same month
salaryPaymentSchema.index(
  { employeeId: 1, paymentMonth: 1 },
  { unique: true, partialFilterExpression: { status: 'paid' } }
);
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

export const SalaryPayment = mongoose.model<ISalaryPayment, SalaryPaymentModel>(
  'SalaryPayment',
  salaryPaymentSchema
);
