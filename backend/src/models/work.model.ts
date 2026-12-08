import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, roundCurrency } from '../utils/money';

export type WorkServiceType =
  | 'wiring'
  | 'appliance_repair'
  | 'panel_upgrade'
  | 'lighting'
  | 'maintenance'
  | 'emergency'
  | 'installation'
  | 'other';

export type WorkStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export type WorkPriority = 'low' | 'medium' | 'high' | 'urgent';
export type WorkPaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface IWork {
  workNumber: string;
  customerId: Types.ObjectId;
  assignedEmployeeIds: Types.ObjectId[];
  title: string;
  description?: string;
  serviceType: WorkServiceType;
  locationAddress: string;
  status: WorkStatus;
  priority: WorkPriority;
  scheduledDate?: Date;
  completedDate?: Date;
  laborCharge: number;
  materialCost: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: WorkPaymentStatus;
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type WorkDocument = HydratedDocument<IWork>;
export type WorkModel = Model<IWork>;

const workSchema = new Schema<IWork, WorkModel>(
  {
    workNumber: {
      type: String,
      required: [true, 'Work number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [32, 'Work number cannot exceed 32 characters'],
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer reference is required'],
      index: true,
    },
    assignedEmployeeIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
      default: [],
    },
    title: {
      type: String,
      required: [true, 'Work title is required'],
      trim: true,
      minlength: [3, 'Work title must be at least 3 characters'],
      maxlength: [160, 'Work title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    serviceType: {
      type: String,
      enum: [
        'wiring',
        'appliance_repair',
        'panel_upgrade',
        'lighting',
        'maintenance',
        'emergency',
        'installation',
        'other',
      ],
      default: 'other',
    },
    locationAddress: {
      type: String,
      required: [true, 'Service location address is required'],
      trim: true,
      maxlength: [300, 'Service location cannot exceed 300 characters'],
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    scheduledDate: {
      type: Date,
      index: true,
    },
    completedDate: {
      type: Date,
    },
    laborCharge: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Labor charge cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Labor charge must be a non-negative finite number',
      },
    },
    materialCost: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Material cost cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Material cost must be a non-negative finite number',
      },
    },
    discount: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Discount cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Discount must be a non-negative finite number',
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Total amount cannot be negative'],
    },
    paidAmount: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Paid amount cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Paid amount must be a non-negative finite number',
      },
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partial', 'paid'],
      default: 'unpaid',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    collection: 'works',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

workSchema.pre('validate', function calculateAndValidateFinancials(next) {
  const labor = roundCurrency(this.laborCharge ?? 0);
  const material = roundCurrency(this.materialCost ?? 0);
  const discount = roundCurrency(this.discount ?? 0);
  const paid = roundCurrency(this.paidAmount ?? 0);

  this.laborCharge = labor;
  this.materialCost = material;
  this.discount = discount;
  this.paidAmount = paid;

  const grossAmount = roundCurrency(labor + material);
  if (discount > grossAmount) {
    this.invalidate('discount', 'Discount cannot exceed labor charge plus material cost');
    return next();
  }

  const totalAmount = roundCurrency(grossAmount - discount);
  this.totalAmount = totalAmount;

  if (paid > totalAmount) {
    this.invalidate('paidAmount', 'Paid amount cannot exceed total work amount');
    return next();
  }

  if (paid === 0) {
    this.paymentStatus = totalAmount === 0 && this.paymentStatus === 'paid' ? 'paid' : 'unpaid';
  } else if (paid >= totalAmount) {
    this.paymentStatus = 'paid';
  } else {
    this.paymentStatus = 'partial';
  }

  if (this.status === 'completed' && !this.completedDate) {
    this.completedDate = new Date();
  }

  return next();
});

export const Work = mongoose.model<IWork, WorkModel>('Work', workSchema);
