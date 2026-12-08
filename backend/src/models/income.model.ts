import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, isPositiveFinite, roundCurrency } from '../utils/money';
import { getNextSequence } from './counter.model';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
export type IncomeCategory = 'service_payment' | 'advance' | 'material_reimbursement' | 'other';
export type IncomeEntryType = 'payment' | 'refund' | 'correction';
export type IncomeStatus = 'completed' | 'partially_refunded' | 'refunded';

export interface IIncomeAuditEntry {
  _id?: Types.ObjectId;
  action: 'created' | 'corrected' | 'refunded';
  previousAmount?: number;
  newAmount?: number;
  previousMethod?: PaymentMethod;
  newMethod?: PaymentMethod;
  reason?: string;
  performedBy?: Types.ObjectId;
  performedAt: Date;
}

export interface IIncome {
  paymentId: string;
  receiptNumber: string;
  workId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  entryType: IncomeEntryType;
  status: IncomeStatus;
  amount: number;
  signedAmount: number;
  refundedAmount: number;
  parentPaymentId?: Types.ObjectId;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  category: IncomeCategory;
  transactionReference?: string;
  idempotencyKey?: string;
  isOverpaymentAuthorized: boolean;
  overpaymentReason?: string;
  workTotalBillSnapshot?: number;
  previousPaymentsSnapshot?: number;
  remainingBalanceSnapshot?: number;
  notes?: string;
  auditHistory: IIncomeAuditEntry[];
  recordedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type IncomeDocument = HydratedDocument<IIncome>;
export type IncomeModel = Model<IIncome>;

const incomeAuditSchema = new Schema<IIncomeAuditEntry>(
  {
    action: {
      type: String,
      enum: ['created', 'corrected', 'refunded'],
      required: true,
    },
    previousAmount: Number,
    newAmount: Number,
    previousMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque'],
    },
    newMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque'],
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [500, 'Audit reason cannot exceed 500 characters'],
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    performedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: true }
);

const incomeSchema = new Schema<IIncome, IncomeModel>(
  {
    paymentId: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [32, 'Payment ID cannot exceed 32 characters'],
    },
    receiptNumber: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [32, 'Receipt number cannot exceed 32 characters'],
    },
    workId: {
      type: Schema.Types.ObjectId,
      ref: 'Work',
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      index: true,
    },
    entryType: {
      type: String,
      enum: ['payment', 'refund', 'correction'],
      default: 'payment',
      index: true,
    },
    status: {
      type: String,
      enum: ['completed', 'partially_refunded', 'refunded'],
      default: 'completed',
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      validate: {
        validator: isPositiveFinite,
        message: 'Income amount must be greater than zero',
      },
    },
    signedAmount: {
      type: Number,
      required: true,
      default: 0,
    },
    refundedAmount: {
      type: Number,
      default: 0,
      min: [0, 'Refunded amount cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Refunded amount must be non-negative',
      },
    },
    parentPaymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Income',
      index: true,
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
      index: true,
    },
    category: {
      type: String,
      enum: ['service_payment', 'advance', 'material_reimbursement', 'other'],
      default: 'service_payment',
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
    isOverpaymentAuthorized: {
      type: Boolean,
      default: false,
    },
    overpaymentReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Overpayment authorization reason cannot exceed 300 characters'],
    },
    workTotalBillSnapshot: {
      type: Number,
      min: 0,
    },
    previousPaymentsSnapshot: {
      type: Number,
      min: 0,
    },
    remainingBalanceSnapshot: {
      type: Number,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    auditHistory: {
      type: [incomeAuditSchema],
      default: [],
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    collection: 'income',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate payment submissions when reference or idempotency key is provided
incomeSchema.index({ transactionReference: 1 }, { unique: true, sparse: true });
incomeSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

incomeSchema.pre('validate', function normalizeIncomeFields(next) {
  if (typeof this.amount === 'number' && Number.isFinite(this.amount)) {
    this.amount = roundCurrency(this.amount);
    this.signedAmount =
      this.entryType === 'refund' ? -roundCurrency(this.amount) : roundCurrency(this.amount);
  }
  if (typeof this.refundedAmount === 'number' && Number.isFinite(this.refundedAmount)) {
    this.refundedAmount = roundCurrency(this.refundedAmount);
  }
  if (this.transactionReference === '') {
    this.transactionReference = undefined;
  }
  if (this.idempotencyKey === '') {
    this.idempotencyKey = undefined;
  }
  if (this.overpaymentReason === '') {
    this.overpaymentReason = undefined;
  }
  return next();
});

incomeSchema.pre('save', async function assignPaymentIdentifiers(next) {
  if (!this.paymentId) {
    const paySeq = await getNextSequence('payment');
    this.paymentId = `PAY-${String(paySeq).padStart(4, '0')}`;
  }
  if (!this.receiptNumber) {
    const rcpSeq = await getNextSequence('receipt');
    this.receiptNumber = `RCP-${String(rcpSeq).padStart(4, '0')}`;
  }
  return next();
});

export const Income = mongoose.model<IIncome, IncomeModel>('Income', incomeSchema);
