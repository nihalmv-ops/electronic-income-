import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';
import { getNextSequence } from './counter.model';

export interface ICustomer {
  customerId: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  alternatePhone?: string;
  email?: string;
  address: string;
  location: string;
  notes?: string;
  registrationDate: Date;
  isActive: boolean;
  isArchived: boolean;
  archivedAt?: Date;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type CustomerDocument = HydratedDocument<ICustomer>;
export type CustomerModel = Model<ICustomer>;

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

const customerSchema = new Schema<ICustomer, CustomerModel>(
  {
    customerId: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      immutable: true,
      maxlength: [24, 'Customer ID cannot exceed 24 characters'],
    },
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Customer name must be at least 2 characters'],
      maxlength: [120, 'Customer name cannot exceed 120 characters'],
    },
    phone: {
      type: String,
      required: [true, 'Customer phone number is required'],
      unique: true,
      trim: true,
      match: [/^[0-9+\-\s()]{7,20}$/, 'Please provide a valid phone number'],
    },
    normalizedPhone: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    alternatePhone: {
      type: String,
      trim: true,
      match: [/^[0-9+\-\s()]{7,20}$/, 'Please provide a valid alternate phone number'],
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    address: {
      type: String,
      required: [true, 'Customer address is required'],
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    location: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Location cannot exceed 120 characters'],
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    registrationDate: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    archivedAt: {
      type: Date,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    collection: 'customers',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        delete ret.normalizedPhone;
        return ret;
      },
    },
  }
);

customerSchema.index({ name: 'text', address: 'text', location: 'text' });

customerSchema.pre('validate', function prepareCustomerFields(next) {
  if (typeof this.phone === 'string') {
    const digits = normalizePhoneDigits(this.phone);
    if (digits.length < 7 || digits.length > 15) {
      this.invalidate('phone', 'Phone number must contain between 7 and 15 digits');
      return next();
    }
    this.normalizedPhone = digits;
  }

  if (this.alternatePhone === '') {
    this.alternatePhone = undefined;
  }
  if (this.email === '') {
    this.email = undefined;
  }
  if (this.notes === '') {
    this.notes = undefined;
  }

  if (this.isArchived) {
    this.isActive = false;
    if (!this.archivedAt) {
      this.archivedAt = new Date();
    }
  } else {
    this.isActive = true;
    this.archivedAt = undefined;
  }

  return next();
});

customerSchema.pre('save', async function assignCustomerIdIfMissing(next) {
  if (!this.customerId) {
    const seq = await getNextSequence('customer');
    this.customerId = `CUST-${String(seq).padStart(4, '0')}`;
  }
  return next();
});

export const Customer = mongoose.model<ICustomer, CustomerModel>('Customer', customerSchema);
