import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, isPositiveFinite, roundCurrency } from '../utils/money';
import { getNextSequence } from './counter.model';

export type WorkServiceType =
  | 'wiring'
  | 'appliance_repair'
  | 'panel_upgrade'
  | 'lighting'
  | 'maintenance'
  | 'emergency'
  | 'installation'
  | 'other';

export type WorkStatus =
  | 'new'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'pending';

export type WorkPriority = 'low' | 'medium' | 'high' | 'urgent';
export type WorkPaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface IWorkMaterial {
  _id?: Types.ObjectId;
  name: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  customerCharge: number;
}

export interface IWorkEmployeeAssignment {
  _id?: Types.ObjectId;
  employeeId: Types.ObjectId;
  assignedAt: Date;
  unassignedAt?: Date;
  isActive: boolean;
  notes?: string;
}

export interface IWork {
  workNumber: string;
  customerId: Types.ObjectId;
  assignedEmployeeIds: Types.ObjectId[];
  assignmentHistory: IWorkEmployeeAssignment[];
  title: string;
  description?: string;
  serviceType: WorkServiceType;
  locationAddress: string;
  status: WorkStatus;
  priority: WorkPriority;
  registrationDate: Date;
  scheduledDate?: Date;
  actualStartDate?: Date;
  completedDate?: Date;
  workingDays: number;
  materials: IWorkMaterial[];
  materialCost: number;
  materialCustomerCharge: number;
  laborCharge: number;
  otherCharges: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  allowOverpayment?: boolean;
  paymentStatus: WorkPaymentStatus;
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type WorkDocument = HydratedDocument<IWork>;
export type WorkModel = Model<IWork>;

const workMaterialSchema = new Schema<IWorkMaterial>(
  {
    name: {
      type: String,
      required: [true, 'Material name is required'],
      trim: true,
      maxlength: [140, 'Material name cannot exceed 140 characters'],
    },
    quantity: {
      type: Number,
      required: [true, 'Material quantity is required'],
      validate: {
        validator: isPositiveFinite,
        message: 'Material quantity must be greater than zero',
      },
    },
    unitCost: {
      type: Number,
      required: [true, 'Material unit cost is required'],
      min: [0, 'Unit cost cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Unit cost must be a non-negative finite number',
      },
    },
    totalCost: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Material total cost cannot be negative'],
    },
    customerCharge: {
      type: Number,
      required: [true, 'Customer material charge is required'],
      min: [0, 'Customer material charge cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Customer material charge must be a non-negative finite number',
      },
    },
  },
  { _id: true }
);

const workAssignmentHistorySchema = new Schema<IWorkEmployeeAssignment>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    assignedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    unassignedAt: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Assignment note cannot exceed 300 characters'],
    },
  },
  { _id: true }
);

const workSchema = new Schema<IWork, WorkModel>(
  {
    workNumber: {
      type: String,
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
      index: true,
    },
    assignmentHistory: {
      type: [workAssignmentHistorySchema],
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
      enum: ['new', 'assigned', 'in_progress', 'completed', 'cancelled', 'pending'],
      default: 'new',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    registrationDate: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    scheduledDate: {
      type: Date,
      index: true,
    },
    actualStartDate: {
      type: Date,
    },
    completedDate: {
      type: Date,
    },
    workingDays: {
      type: Number,
      default: 0,
      min: [0, 'Working days cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Working days must be a non-negative finite number',
      },
    },
    materials: {
      type: [workMaterialSchema],
      default: [],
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
    materialCustomerCharge: {
      type: Number,
      default: undefined,
      min: [0, 'Customer material charge cannot be negative'],
      validate: {
        validator: (value: unknown) => value === undefined || isNonNegativeFinite(value),
        message: 'Customer material charge must be a non-negative finite number',
      },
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
    otherCharges: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Other charges cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Other charges must be a non-negative finite number',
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
    allowOverpayment: {
      type: Boolean,
      default: false,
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

workSchema.pre('validate', function calculateAndValidateWork(next) {
  // Normalize materials and compute totals if material rows exist
  if (Array.isArray(this.materials) && this.materials.length > 0) {
    let computedMaterialCost = 0;
    let computedCustomerMaterialCharge = 0;

    for (const item of this.materials) {
      const qty = Number(item.quantity ?? 0);
      const unitCost = roundCurrency(item.unitCost ?? 0);
      const lineTotalCost = roundCurrency(qty * unitCost);
      const lineCustomerCharge = roundCurrency(item.customerCharge ?? 0);

      item.unitCost = unitCost;
      item.totalCost = lineTotalCost;
      item.customerCharge = lineCustomerCharge;

      computedMaterialCost = roundCurrency(computedMaterialCost + lineTotalCost);
      computedCustomerMaterialCharge = roundCurrency(
        computedCustomerMaterialCharge + lineCustomerCharge
      );
    }

    this.materialCost = computedMaterialCost;
    this.materialCustomerCharge = computedCustomerMaterialCharge;
  } else {
    this.materialCost = roundCurrency(this.materialCost ?? 0);
    // Preserve backward compatibility when materialCustomerCharge is omitted
    if (this.materialCustomerCharge === undefined || this.materialCustomerCharge === null) {
      this.materialCustomerCharge = this.materialCost;
    } else {
      this.materialCustomerCharge = roundCurrency(this.materialCustomerCharge);
    }
  }

  const labor = roundCurrency(this.laborCharge ?? 0);
  const other = roundCurrency(this.otherCharges ?? 0);
  const customerMat = roundCurrency(this.materialCustomerCharge ?? 0);
  const discount = roundCurrency(this.discount ?? 0);
  const paid = roundCurrency(this.paidAmount ?? 0);

  this.laborCharge = labor;
  this.otherCharges = other;
  this.materialCustomerCharge = customerMat;
  this.discount = discount;
  this.paidAmount = paid;

  const grossAmount = roundCurrency(customerMat + labor + other);
  if (discount > grossAmount) {
    this.invalidate(
      'discount',
      'Discount cannot exceed material customer charges plus labour and other charges'
    );
    return next();
  }

  const totalAmount = roundCurrency(grossAmount - discount);
  this.totalAmount = totalAmount;

  if (paid > totalAmount && !this.allowOverpayment) {
    this.invalidate('paidAmount', 'Paid amount cannot exceed total customer bill');
    return next();
  }

  if (paid === 0) {
    this.paymentStatus = totalAmount === 0 && this.paymentStatus === 'paid' ? 'paid' : 'unpaid';
  } else if (paid >= totalAmount) {
    this.paymentStatus = 'paid';
  } else {
    this.paymentStatus = 'partial';
  }

  // Date & status tracking guards
  if (this.status === 'in_progress' && !this.actualStartDate) {
    this.actualStartDate = new Date();
  }
  if (this.status === 'completed' && !this.completedDate) {
    this.completedDate = new Date();
  }

  if (this.actualStartDate && this.completedDate && this.completedDate < this.actualStartDate) {
    this.invalidate('completedDate', 'Completion date cannot be earlier than actual start date');
    return next();
  }

  if (
    (!this.workingDays || this.workingDays === 0) &&
    this.actualStartDate &&
    this.completedDate
  ) {
    const diffMs = this.completedDate.getTime() - this.actualStartDate.getTime();
    this.workingDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }

  return next();
});

workSchema.pre('save', async function assignWorkNumberIfMissing(next) {
  if (!this.workNumber) {
    const seq = await getNextSequence('work');
    this.workNumber = `WRK-${String(seq).padStart(4, '0')}`;
  }
  return next();
});

export const Work = mongoose.model<IWork, WorkModel>('Work', workSchema);
