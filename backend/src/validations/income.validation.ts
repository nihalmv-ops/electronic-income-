import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid MongoDB ObjectId');

const optionalObjectIdSchema = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  objectIdSchema.optional()
);

const optionalDateSchema = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce.date().optional()
);

export const paymentMethodEnum = z.enum([
  'cash',
  'upi',
  'bank_transfer',
  'card',
  'cheque',
]);

export const incomeCategoryEnum = z.enum([
  'service_payment',
  'advance',
  'material_reimbursement',
  'other',
]);

export const incomeIdParamSchema = z.object({
  id: objectIdSchema,
});

export const incomeCustomerParamSchema = z.object({
  customerId: objectIdSchema,
});

export const incomeWorkParamSchema = z.object({
  workId: objectIdSchema,
});

export const createPaymentSchema = z.object({
  customerId: objectIdSchema,
  workId: optionalObjectIdSchema,
  amount: z.coerce
    .number()
    .finite()
    .positive('Payment amount must be greater than zero'),
  paymentDate: optionalDateSchema,
  paymentMethod: paymentMethodEnum,
  category: incomeCategoryEnum.default('service_payment'),
  transactionReference: z
    .string()
    .trim()
    .max(100, 'Transaction reference cannot exceed 100 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  idempotencyKey: z
    .string()
    .trim()
    .max(120, 'Idempotency key cannot exceed 120 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  allowOverpayment: z.boolean().default(false),
  overpaymentReason: z
    .string()
    .trim()
    .max(300, 'Overpayment authorization reason cannot exceed 300 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  notes: z
    .string()
    .trim()
    .max(1000, 'Notes cannot exceed 1000 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export const correctPaymentSchema = z.object({
  amount: z.coerce
    .number()
    .finite()
    .positive('Corrected amount must be greater than zero')
    .optional(),
  paymentMethod: paymentMethodEnum.optional(),
  paymentDate: optionalDateSchema,
  transactionReference: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  allowOverpayment: z.boolean().default(false),
  reason: z
    .string()
    .trim()
    .min(3, 'An authorization reason (at least 3 characters) is required for corrections')
    .max(500),
});

export const refundPaymentSchema = z.object({
  amount: z.coerce
    .number()
    .finite()
    .positive('Refund amount must be greater than zero'),
  paymentMethod: paymentMethodEnum.optional(),
  refundDate: optionalDateSchema,
  transactionReference: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  reason: z
    .string()
    .trim()
    .min(3, 'An authorization reason (at least 3 characters) is required for refunds')
    .max(500),
});

export const listIncomeQuerySchema = z.object({
  search: z.string().trim().optional(),
  customerId: optionalObjectIdSchema,
  workId: optionalObjectIdSchema,
  paymentMethod: z.enum(['all', 'cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('all'),
  entryType: z.enum(['all', 'payment', 'refund', 'correction']).default('all'),
  status: z.enum(['all', 'completed', 'partially_refunded', 'refunded']).default('all'),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const incomeSummaryQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const incomeReportQuerySchema = z.object({
  type: z
    .enum(['daily', 'weekly', 'monthly', 'yearly', 'custom', 'payment_method'])
    .default('monthly'),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  paymentMethod: z.enum(['all', 'cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('all'),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type CorrectPaymentInput = z.infer<typeof correctPaymentSchema>;
export type RefundPaymentInput = z.infer<typeof refundPaymentSchema>;
export type ListIncomeQuery = z.infer<typeof listIncomeQuerySchema>;
export type IncomeSummaryQuery = z.infer<typeof incomeSummaryQuerySchema>;
export type IncomeReportQuery = z.infer<typeof incomeReportQuerySchema>;
