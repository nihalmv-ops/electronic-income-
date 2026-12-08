import mongoose from 'mongoose';
import { z } from 'zod';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const salaryRecordIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid salary record ID'),
});

export const salaryPaymentIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid salary payment ID'),
});

export const salaryRulesSchema = z
  .object({
    paidLeaveLimit: z.coerce.number().int().min(0).max(31).default(2),
    weeklyOffPaid: z.boolean().default(true),
    halfDayWeight: z.coerce.number().finite().min(0).max(1).default(0.5),
    absentDeductionMode: z.enum(['prorata', 'none']).default('prorata'),
    overtimeHourlyRate: z.coerce.number().finite().min(0).default(0),
  })
  .default({
    paidLeaveLimit: 2,
    weeklyOffPaid: true,
    halfDayWeight: 0.5,
    absentDeductionMode: 'prorata',
    overtimeHourlyRate: 0,
  });

export const calculateSalarySchema = z.object({
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID'),
  salaryMonth: z.string().trim().regex(MONTH_REGEX, 'Salary month must follow YYYY-MM format'),
  bonusAdjustment: z.coerce.number().finite().min(0).optional().default(0),
  penaltyDeduction: z.coerce.number().finite().min(0).optional().default(0),
  rules: salaryRulesSchema.optional(),
});

export const generateSalarySchema = z.object({
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID'),
  salaryMonth: z.string().trim().regex(MONTH_REGEX, 'Salary month must follow YYYY-MM format'),
  bonusAdjustment: z.coerce.number().finite().min(0).optional().default(0),
  penaltyDeduction: z.coerce.number().finite().min(0).optional().default(0),
  adjustmentReason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
  rules: salaryRulesSchema.optional(),
});

export const adjustSalaryRecordSchema = z.object({
  bonusAdjustment: z.coerce.number().finite().min(0).optional(),
  penaltyDeduction: z.coerce.number().finite().min(0).optional(),
  reason: z.string().trim().min(3, 'Adjustment reason is required (min 3 characters)').max(500),
  notes: z.string().trim().max(1000).optional(),
});

export const listSalariesQuerySchema = z.object({
  month: z.string().trim().regex(MONTH_REGEX, 'Month must follow YYYY-MM format').optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID')
    .optional(),
  status: z.enum(['all', 'generated', 'partially_paid', 'paid']).optional(),
});

export const createSalaryPaymentSchema = z
  .object({
    employeeId: z
      .string()
      .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID'),
    salaryRecordId: z
      .string()
      .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid salary record ID')
      .optional(),
    paymentMonth: z.string().trim().regex(MONTH_REGEX, 'Payment month must follow YYYY-MM format'),
    paymentType: z.enum(['salary', 'partial', 'advance']).default('salary'),
    baseAmount: z.coerce.number().finite().min(0),
    overtimeBonus: z.coerce.number().finite().min(0).optional().default(0),
    deductions: z.coerce.number().finite().min(0).optional().default(0),
    paymentDate: z.coerce.date().optional(),
    paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('cash'),
    transactionReference: z.string().trim().max(100).optional(),
    idempotencyKey: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    const gross = data.baseAmount + (data.overtimeBonus ?? 0);
    if (gross <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Payment amount must be greater than zero',
        path: ['baseAmount'],
      });
    }
    if ((data.deductions ?? 0) > gross) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Deductions cannot exceed gross payment amount',
        path: ['deductions'],
      });
    }
  });

export const cancelSalaryPaymentSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason is required (min 3 characters)').max(500),
});

export const listSalaryPaymentsQuerySchema = z.object({
  month: z.string().trim().regex(MONTH_REGEX, 'Month must follow YYYY-MM format').optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID')
    .optional(),
  paymentType: z.enum(['all', 'salary', 'partial', 'advance']).optional(),
  status: z.enum(['all', 'paid', 'cancelled']).optional(),
});

export const salaryReportQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.string().trim().regex(MONTH_REGEX, 'Month must follow YYYY-MM format').optional(),
  employeeId: z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID')
    .optional(),
});

export type SalaryRulesInput = z.infer<typeof salaryRulesSchema>;
export type CalculateSalaryInput = z.infer<typeof calculateSalarySchema>;
export type GenerateSalaryInput = z.infer<typeof generateSalarySchema>;
export type AdjustSalaryRecordInput = z.infer<typeof adjustSalaryRecordSchema>;
export type ListSalariesQuery = z.infer<typeof listSalariesQuerySchema>;
export type CreateSalaryPaymentInput = z.infer<typeof createSalaryPaymentSchema>;
export type CancelSalaryPaymentInput = z.infer<typeof cancelSalaryPaymentSchema>;
export type ListSalaryPaymentsQuery = z.infer<typeof listSalaryPaymentsQuerySchema>;
export type SalaryReportQuery = z.infer<typeof salaryReportQuerySchema>;
