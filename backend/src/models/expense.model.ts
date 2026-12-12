import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isPositiveFinite, roundCurrency } from '../utils/money';
import { getNextSequence } from './counter.model';
import type { PaymentMethod } from './income.model';

export type ExpenseCategory = string;

export interface IExpenseReceiptAttachment {
  fileName: string;
  originalName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  sizeBytes: number;
  uploadedAt: Date;
  storageBackend?: 'gridfs' | 'local';
  storageKey?: string;
}

export interface IExpenseAuditEntry {
  _id?: Types.ObjectId;
  action: 'created' | 'updated' | 'archived' | 'restored' | 'receipt_uploaded' | 'receipt_removed';
  previousAmount?: number;
  newAmount?: number;
  previousCategory?: string;
  newCategory?: string;
  reason?: string;
  performedBy?: Types.ObjectId;
  performedAt: Date;
}

export interface IExpense {
  expenseId: string;
  title: string;
  description: string;
  category: ExpenseCategory;
  categoryId?: Types.ObjectId;
  categoryName: string;
  amount: number;
  expenseDate: Date;
  paymentMethod: PaymentMethod;
  vendorName?: string;
  workId?: Types.ObjectId;
  isSalaryPayment?: boolean;
  salaryPaymentId?: Types.ObjectId;
  receiptReference?: string;
  receiptAttachment?: IExpenseReceiptAttachment;
  idempotencyKey?: string;
  isArchived: boolean;
  archivedAt?: Date;
  notes?: string;
  auditHistory: IExpenseAuditEntry[];
  recordedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ExpenseDocument = HydratedDocument<IExpense>;
export type ExpenseModel = Model<IExpense>;

const LEGACY_CATEGORY_LABELS: Record<string, string> = {
  materials: 'Electrical materials',
  electrical_materials: 'Electrical materials',
  transport: 'Petrol and transportation',
  petrol_and_transportation: 'Petrol and transportation',
  tools: 'Tools and equipment',
  tools_and_equipment: 'Tools and equipment',
  rent: 'Shop rent',
  shop_rent: 'Shop rent',
  utilities: 'Electricity bills',
  electricity_bills: 'Electricity bills',
  maintenance: 'Maintenance',
  employee_salaries: 'Employee salaries',
  marketing: 'Marketing',
  other: 'Other expenses',
  other_expenses: 'Other expenses',
};

const receiptAttachmentSchema = new Schema<IExpenseReceiptAttachment>(
  {
    fileName: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true },
    mimeType: {
      type: String,
      enum: ['image/jpeg', 'image/png', 'application/pdf'],
      required: true,
    },
    sizeBytes: { type: Number, required: true, min: 1 },
    uploadedAt: { type: Date, required: true, default: Date.now },
    storageBackend: { type: String, enum: ['gridfs', 'local'], default: 'gridfs' },
    storageKey: { type: String, trim: true },
  },
  { _id: false }
);

const expenseAuditSchema = new Schema<IExpenseAuditEntry>(
  {
    action: {
      type: String,
      enum: ['created', 'updated', 'archived', 'restored', 'receipt_uploaded', 'receipt_removed'],
      required: true,
    },
    previousAmount: Number,
    newAmount: Number,
    previousCategory: String,
    newCategory: String,
    reason: { type: String, trim: true, maxlength: 500 },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    performedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: true }
);

const expenseSchema = new Schema<IExpense, ExpenseModel>(
  {
    expenseId: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [32, 'Expense ID cannot exceed 32 characters'],
    },
    title: {
      type: String,
      required: [true, 'Expense description is required'],
      trim: true,
      minlength: [2, 'Expense description must be at least 2 characters'],
      maxlength: [240, 'Expense description cannot exceed 240 characters'],
    },
    description: {
      type: String,
      required: [true, 'Expense description is required'],
      trim: true,
      minlength: [2, 'Expense description must be at least 2 characters'],
      maxlength: [500, 'Expense description cannot exceed 500 characters'],
    },
    category: {
      type: String,
      required: [true, 'Expense category is required'],
      trim: true,
      lowercase: true,
      maxlength: [80, 'Category cannot exceed 80 characters'],
      index: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'ExpenseCategory',
      index: true,
    },
    categoryName: {
      type: String,
      trim: true,
      maxlength: [100, 'Category name cannot exceed 100 characters'],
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
      index: true,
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
    isSalaryPayment: {
      type: Boolean,
      default: false,
      index: true,
    },
    salaryPaymentId: {
      type: Schema.Types.ObjectId,
      ref: 'SalaryPayment',
    },
    receiptReference: {
      type: String,
      trim: true,
      maxlength: [100, 'Receipt reference cannot exceed 100 characters'],
    },
    receiptAttachment: {
      type: receiptAttachmentSchema,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: [120, 'Idempotency key cannot exceed 120 characters'],
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    archivedAt: {
      type: Date,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    auditHistory: {
      type: [expenseAuditSchema],
      default: [],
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

expenseSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
expenseSchema.index({ salaryPaymentId: 1 }, { unique: true, sparse: true });

expenseSchema.pre('validate', function normalizeExpenseFields(next) {
  if (!this.title && this.description) {
    this.title = this.description.slice(0, 240);
  }
  if (!this.description && this.title) {
    this.description = this.title;
  }

  if (typeof this.amount === 'number' && Number.isFinite(this.amount)) {
    this.amount = roundCurrency(this.amount);
  }

  if (!this.categoryName && this.category) {
    this.categoryName =
      LEGACY_CATEGORY_LABELS[this.category] ??
      this.category
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
  }

  if (this.idempotencyKey === '') {
    this.idempotencyKey = undefined;
  }
  if (this.vendorName === '') {
    this.vendorName = undefined;
  }
  if (this.receiptReference === '') {
    this.receiptReference = undefined;
  }
  if (this.notes === '') {
    this.notes = undefined;
  }

  if (this.isArchived && !this.archivedAt) {
    this.archivedAt = new Date();
  } else if (!this.isArchived) {
    this.archivedAt = undefined;
  }

  return next();
});

expenseSchema.pre('save', async function assignExpenseId(next) {
  if (!this.expenseId) {
    const seq = await getNextSequence('expense');
    this.expenseId = `EXP-${String(seq).padStart(4, '0')}`;
  }
  return next();
});

export const Expense = mongoose.model<IExpense, ExpenseModel>('Expense', expenseSchema);
