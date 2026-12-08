import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { isNonNegativeFinite, roundCurrency } from '../utils/money';
import { getNextSequence } from './counter.model';

export type EmployeeRole = 'electrician' | 'senior_electrician' | 'helper' | 'technician';
export type SalaryType = 'monthly' | 'daily';

export interface IEmployee {
  employeeCode: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  role: EmployeeRole;
  salaryType: SalaryType;
  monthlySalary: number;
  dailyWage: number;
  baseSalary: number;
  joiningDate: Date;
  isActive: boolean;
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type EmployeeDocument = HydratedDocument<IEmployee>;
export type EmployeeModel = Model<IEmployee>;

const employeeSchema = new Schema<IEmployee, EmployeeModel>(
  {
    employeeCode: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [24, 'Employee code cannot exceed 24 characters'],
    },
    name: {
      type: String,
      required: [true, 'Employee name is required'],
      trim: true,
      minlength: [2, 'Employee name must be at least 2 characters'],
      maxlength: [120, 'Employee name cannot exceed 120 characters'],
    },
    phone: {
      type: String,
      required: [true, 'Employee phone number is required'],
      unique: true,
      trim: true,
      match: [/^[0-9+\-\s()]{7,20}$/, 'Please provide a valid phone number'],
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    address: {
      type: String,
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    role: {
      type: String,
      enum: ['electrician', 'senior_electrician', 'helper', 'technician'],
      default: 'electrician',
    },
    salaryType: {
      type: String,
      enum: ['monthly', 'daily'],
      default: 'monthly',
    },
    monthlySalary: {
      type: Number,
      default: 0,
      min: [0, 'Monthly salary cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Monthly salary must be a non-negative finite number',
      },
    },
    dailyWage: {
      type: Number,
      default: 0,
      min: [0, 'Daily wage cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Daily wage must be a non-negative finite number',
      },
    },
    baseSalary: {
      type: Number,
      required: [true, 'Base salary is required'],
      min: [0, 'Base salary cannot be negative'],
      validate: {
        validator: isNonNegativeFinite,
        message: 'Base salary must be a non-negative finite number',
      },
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required'],
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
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
    collection: 'employees',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

employeeSchema.pre('validate', function prepareEmployeeFields(next) {
  if (typeof this.monthlySalary === 'number' && Number.isFinite(this.monthlySalary)) {
    this.monthlySalary = roundCurrency(this.monthlySalary);
  }
  if (typeof this.dailyWage === 'number' && Number.isFinite(this.dailyWage)) {
    this.dailyWage = roundCurrency(this.dailyWage);
  }
  if (typeof this.baseSalary === 'number' && Number.isFinite(this.baseSalary)) {
    this.baseSalary = roundCurrency(this.baseSalary);
  }

  if (this.salaryType === 'monthly') {
    if ((this.baseSalary === undefined || this.baseSalary === null) && typeof this.monthlySalary === 'number') {
      this.baseSalary = this.monthlySalary;
    } else if ((!this.monthlySalary || this.monthlySalary === 0) && typeof this.baseSalary === 'number') {
      this.monthlySalary = this.baseSalary;
    } else if (this.isModified('monthlySalary') && !this.isModified('baseSalary')) {
      this.baseSalary = this.monthlySalary;
    } else if (this.isModified('baseSalary') && !this.isModified('monthlySalary')) {
      this.monthlySalary = this.baseSalary;
    }
    this.dailyWage = roundCurrency(this.dailyWage ?? 0);
  } else {
    if ((this.baseSalary === undefined || this.baseSalary === null) && typeof this.dailyWage === 'number') {
      this.baseSalary = this.dailyWage;
    } else if ((!this.dailyWage || this.dailyWage === 0) && typeof this.baseSalary === 'number') {
      this.dailyWage = this.baseSalary;
    } else if (this.isModified('dailyWage') && !this.isModified('baseSalary')) {
      this.baseSalary = this.dailyWage;
    } else if (this.isModified('baseSalary') && !this.isModified('dailyWage')) {
      this.dailyWage = this.baseSalary;
    }
    this.monthlySalary = roundCurrency(this.monthlySalary ?? 0);
  }

  return next();
});

employeeSchema.pre('save', async function assignEmployeeCodeIfMissing(next) {
  if (!this.employeeCode) {
    const seq = await getNextSequence('employee');
    this.employeeCode = `EMP-${String(seq).padStart(4, '0')}`;
  }
  return next();
});

export const Employee = mongoose.model<IEmployee, EmployeeModel>('Employee', employeeSchema);
