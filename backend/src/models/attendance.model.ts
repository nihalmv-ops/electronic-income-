import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';

export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'paid_leave' | 'weekly_off' | 'leave';

export interface IAttendanceAuditEntry {
  _id?: Types.ObjectId;
  action: 'marked' | 'corrected';
  previousStatus?: AttendanceStatus;
  newStatus: AttendanceStatus;
  previousOvertimeHours?: number;
  newOvertimeHours: number;
  previousNotes?: string;
  newNotes?: string;
  reason?: string;
  performedBy?: Types.ObjectId;
  performedAt: Date;
}

export interface IAttendance {
  employeeId: Types.ObjectId;
  date: Date;
  status: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  overtimeHours: number;
  notes?: string;
  markedBy?: Types.ObjectId;
  auditHistory: IAttendanceAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export type AttendanceDocument = HydratedDocument<IAttendance>;
export type AttendanceModel = Model<IAttendance>;

function normalizeUtcMidnight(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

const attendanceAuditSchema = new Schema<IAttendanceAuditEntry>(
  {
    action: {
      type: String,
      enum: ['marked', 'corrected'],
      required: true,
    },
    previousStatus: {
      type: String,
      enum: ['present', 'absent', 'half_day', 'paid_leave', 'weekly_off', 'leave'],
    },
    newStatus: {
      type: String,
      enum: ['present', 'absent', 'half_day', 'paid_leave', 'weekly_off', 'leave'],
      required: true,
    },
    previousOvertimeHours: Number,
    newOvertimeHours: { type: Number, required: true, default: 0 },
    previousNotes: String,
    newNotes: String,
    reason: { type: String, trim: true, maxlength: 500 },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    performedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: true }
);

const attendanceSchema = new Schema<IAttendance, AttendanceModel>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    date: {
      type: Date,
      required: [true, 'Attendance date is required'],
      index: true,
    },
    status: {
      type: String,
      enum: ['present', 'absent', 'half_day', 'paid_leave', 'weekly_off', 'leave'],
      required: [true, 'Attendance status is required'],
    },
    checkInTime: {
      type: String,
      trim: true,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'checkInTime must be in HH:mm format'],
    },
    checkOutTime: {
      type: String,
      trim: true,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'checkOutTime must be in HH:mm format'],
    },
    overtimeHours: {
      type: Number,
      default: 0,
      min: [0, 'Overtime hours cannot be negative'],
      max: [24, 'Overtime hours cannot exceed 24 hours in a day'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
    markedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    auditHistory: {
      type: [attendanceAuditSchema],
      default: [],
    },
  },
  {
    collection: 'attendance',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate attendance entries for the same employee on the same calendar date
attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });

attendanceSchema.pre('validate', function normalizeDate(next) {
  if (this.date instanceof Date && !Number.isNaN(this.date.getTime())) {
    this.date = normalizeUtcMidnight(this.date);
  }
  return next();
});

export const Attendance = mongoose.model<IAttendance, AttendanceModel>('Attendance', attendanceSchema);
