import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isPositiveFinite, roundCurrency } from '../utils/money';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
export type IncomeCategory = 'service_payment' | 'advance' | 'material_reimbursement' | 'other';

export interface IIncome {
  receiptNumber: string;
  workId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  amount: number;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  category: IncomeCategory;
  transactionReference?: string;
  idempotencyKey?: string;
  notes?: string;
  recordedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type IncomeDocument = HydratedDocument<IIncome>;
export type IncomeModel = Model<IIncome>;

const incomeSchema = new Schema<IIncome, IncomeModel>(
  {
    receiptNumber: {
      type: String,
      required: [true, 'Receipt number is required'],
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
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      validate: {
        validator: isPositiveFinite,
        message: 'Income amount must be greater than zero',
      },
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
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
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
  }
  if (this.transactionReference === '') {
    this.transactionReference = undefined;
  }
  if (this.idempotencyKey === '') {
    this.idempotencyKey = undefined;
  }
  return next();
});

export const Income = mongoose.model<IIncome, IncomeModel>('Income', incomeSchema);
