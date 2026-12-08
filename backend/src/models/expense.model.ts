import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isPositiveFinite, roundCurrency } from '../utils/money';
import type { PaymentMethod } from './income.model';

export type ExpenseCategory =
  | 'materials'
  | 'tools'
  | 'transport'
  | 'rent'
  | 'utilities'
  | 'marketing'
  | 'maintenance'
  | 'other';

export interface IExpense {
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: Date;
  paymentMethod: PaymentMethod;
  vendorName?: string;
  workId?: Types.ObjectId;
  receiptReference?: string;
  notes?: string;
  recordedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ExpenseDocument = HydratedDocument<IExpense>;
export type ExpenseModel = Model<IExpense>;

const expenseSchema = new Schema<IExpense, ExpenseModel>(
  {
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      minlength: [2, 'Expense title must be at least 2 characters'],
      maxlength: [160, 'Expense title cannot exceed 160 characters'],
    },
    category: {
      type: String,
      enum: [
        'materials',
        'tools',
        'transport',
        'rent',
        'utilities',
        'marketing',
        'maintenance',
        'other',
      ],
      required: [true, 'Expense category is required'],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Expense amount is required'],
      validate: {
        validator: isPositiveFinite,
        message: 'Expense amount must be greater than zero',
      },
    },
    expenseDate: {
      type: Date,
      required: [true, 'Expense date is required'],
      default: Date.now,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque'],
      default: 'cash',
    },
    vendorName: {
      type: String,
      trim: true,
      maxlength: [120, 'Vendor name cannot exceed 120 characters'],
    },
    workId: {
      type: Schema.Types.ObjectId,
      ref: 'Work',
      index: true,
    },
    receiptReference: {
      type: String,
      trim: true,
      maxlength: [100, 'Receipt reference cannot exceed 100 characters'],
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
    collection: 'expenses',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

expenseSchema.pre('validate', function normalizeExpenseAmount(next) {
  if (typeof this.amount === 'number' && Number.isFinite(this.amount)) {
    this.amount = roundCurrency(this.amount);
  }
  return next();
});

export const Expense = mongoose.model<IExpense, ExpenseModel>('Expense', expenseSchema);
