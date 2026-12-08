import mongoose from 'mongoose';
import { z } from 'zod';

const ATTENDANCE_STATUS_ENUM = ['present', 'absent', 'half_day', 'paid_leave', 'weekly_off'] as const;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const attendanceIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid attendance ID'),
});

export const markAttendanceSchema = z.object({
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID'),
  date: z.string().trim().min(1, 'Attendance date is required'),
  status: z.enum(ATTENDANCE_STATUS_ENUM),
  checkInTime: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => val === undefined || TIME_REGEX.test(val), 'checkInTime must be in HH:mm format'),
  checkOutTime: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => val === undefined || TIME_REGEX.test(val), 'checkOutTime must be in HH:mm format'),
  overtimeHours: z.coerce.number().finite().min(0).max(24).optional().default(0),
  notes: z.string().trim().max(500).optional(),
});

export const bulkMarkAttendanceSchema = z.object({
  date: z.string().trim().min(1, 'Attendance date is required'),
  entries: z
    .array(
      z.object({
        employeeId: z
          .string()
          .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID'),
        status: z.enum(ATTENDANCE_STATUS_ENUM),
        checkInTime: z
          .string()
          .trim()
          .optional()
          .transform((val) => (val === '' ? undefined : val))
          .refine(
            (val) => val === undefined || TIME_REGEX.test(val),
            'checkInTime must be in HH:mm format'
          ),
        checkOutTime: z
          .string()
          .trim()
          .optional()
          .transform((val) => (val === '' ? undefined : val))
          .refine(
            (val) => val === undefined || TIME_REGEX.test(val),
            'checkOutTime must be in HH:mm format'
          ),
        overtimeHours: z.coerce.number().finite().min(0).max(24).optional().default(0),
        notes: z.string().trim().max(500).optional(),
      })
    )
    .min(1, 'At least one attendance entry is required')
    .max(200),
});

export const correctAttendanceSchema = z.object({
  status: z.enum(ATTENDANCE_STATUS_ENUM),
  checkInTime: z
    .union([z.string().trim(), z.literal('')])
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => val === undefined || TIME_REGEX.test(val), 'checkInTime must be in HH:mm format'),
  checkOutTime: z
    .union([z.string().trim(), z.literal('')])
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => val === undefined || TIME_REGEX.test(val), 'checkOutTime must be in HH:mm format'),
  overtimeHours: z.coerce.number().finite().min(0).max(24).optional(),
  notes: z.string().trim().max(500).optional(),
  reason: z.string().trim().min(3, 'Correction reason is required (min 3 characters)').max(500),
});

export const listAttendanceQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must follow YYYY-MM format')
    .optional(),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must follow YYYY-MM-DD format')
    .optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID')
    .optional(),
  status: z.enum(['all', 'present', 'absent', 'half_day', 'paid_leave', 'weekly_off', 'leave']).optional(),
});

export const attendanceReportQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must follow YYYY-MM format')
    .optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID')
    .optional(),
});

export type MarkAttendanceInput = z.infer<typeof markAttendanceSchema>;
export type BulkMarkAttendanceInput = z.infer<typeof bulkMarkAttendanceSchema>;
export type CorrectAttendanceInput = z.infer<typeof correctAttendanceSchema>;
export type ListAttendanceQuery = z.infer<typeof listAttendanceQuerySchema>;
export type AttendanceReportQuery = z.infer<typeof attendanceReportQuerySchema>;
