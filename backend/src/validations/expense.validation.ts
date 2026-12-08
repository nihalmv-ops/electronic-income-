import mongoose from 'mongoose';
import { z } from 'zod';
import { paymentMethodEnum } from './income.validation';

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

const optionalBoolSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .optional()
  .transform((val) => val === true || val === 'true');

export const expenseIdParamSchema = z.object({
  id: objectIdSchema,
});

export const expenseCategoryIdParamSchema = z.object({
  categoryId: objectIdSchema,
});

export const expenseWorkParamSchema = z.object({
  workId: objectIdSchema,
});

export const createExpenseSchema = z.object({
  category: z.string().trim().min(2, 'Expense category is required').max(80),
  description: z
    .string()
    .trim()
    .min(2, 'Expense description must be at least 2 characters')
    .max(500, 'Expense description cannot exceed 500 characters'),
  title: z.string().trim().max(240).optional(),
  amount: z.coerce
    .number()
    .finite()
    .positive('Expense amount must be greater than zero'),
  expenseDate: optionalDateSchema,
  paymentMethod: paymentMethodEnum.default('cash'),
  vendorName: z
    .string()
    .trim()
    .max(120, 'Vendor name cannot exceed 120 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  workId: optionalObjectIdSchema,
  receiptReference: z
    .string()
    .trim()
    .max(100, 'Receipt reference cannot exceed 100 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  notes: z
    .string()
    .trim()
    .max(1000, 'Notes cannot exceed 1000 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  idempotencyKey: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  confirmDuplicate: optionalBoolSchema,
});

export const updateExpenseSchema = z.object({
  category: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(2).max(500).optional(),
  title: z.string().trim().min(2).max(240).optional(),
  amount: z.coerce
    .number()
    .finite()
    .positive('Expense amount must be greater than zero')
    .optional(),
  expenseDate: optionalDateSchema,
  paymentMethod: paymentMethodEnum.optional(),
  vendorName: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  workId: z.preprocess(
    (val) => (val === '' ? null : val),
    z.union([objectIdSchema, z.null()]).optional()
  ),
  receiptReference: z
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
  removeReceipt: optionalBoolSchema,
  reason: z.string().trim().max(500).optional(),
});

export const listExpensesQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  paymentMethod: z.enum(['all', 'cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('all'),
  workId: optionalObjectIdSchema,
  status: z.enum(['active', 'archived', 'all']).default('active'),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const expenseSummaryQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const expenseReportQuerySchema = z.object({
  type: z
    .enum(['daily', 'weekly', 'monthly', 'yearly', 'category', 'custom'])
    .default('monthly'),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  category: z.string().trim().optional(),
  paymentMethod: z.enum(['all', 'cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('all'),
});

export const createExpenseCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(80, 'Category name cannot exceed 80 characters'),
  description: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export const updateExpenseCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z
      .string()
      .trim()
      .max(300)
      .optional()
      .transform((val) => (val === '' ? undefined : val)),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

export const listCategoriesQuerySchema = z.object({
  includeInactive: optionalBoolSchema,
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
export type ExpenseSummaryQuery = z.infer<typeof expenseSummaryQuerySchema>;
export type ExpenseReportQuery = z.infer<typeof expenseReportQuerySchema>;
export type CreateExpenseCategoryInput = z.infer<typeof createExpenseCategorySchema>;
export type UpdateExpenseCategoryInput = z.infer<typeof updateExpenseCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
