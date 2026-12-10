import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid MongoDB ObjectId');

const optionalDateSchema = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce.date().optional()
);

export const workStatusEnum = z.enum([
  'new',
  'assigned',
  'in_progress',
  'completed',
  'cancelled',
]);

export const workServiceTypeEnum = z.enum([
  'wiring',
  'appliance_repair',
  'panel_upgrade',
  'lighting',
  'maintenance',
  'emergency',
  'installation',
  'other',
]);

export const workPriorityEnum = z.enum(['low', 'medium', 'high', 'urgent']);

export const workMaterialInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Material name is required')
    .max(140, 'Material name cannot exceed 140 characters'),
  quantity: z.coerce.number().finite().positive('Material quantity must be greater than zero'),
  unitCost: z.coerce.number().finite().min(0, 'Unit cost cannot be negative'),
  customerCharge: z.coerce.number().finite().min(0, 'Customer material charge cannot be negative'),
});

export const workIdParamSchema = z.object({
  id: objectIdSchema,
});

export const createWorkSchema = z.object({
  customerId: objectIdSchema,
  title: z
    .string()
    .trim()
    .min(3, 'Work title must be at least 3 characters')
    .max(160, 'Work title cannot exceed 160 characters'),
  description: z
    .string()
    .trim()
    .max(2000, 'Description cannot exceed 2000 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  serviceType: workServiceTypeEnum.default('other'),
  locationAddress: z
    .string()
    .trim()
    .min(3, 'Customer service address must be at least 3 characters')
    .max(300, 'Customer service address cannot exceed 300 characters'),
  priority: workPriorityEnum.default('medium'),
  status: workStatusEnum.optional(),
  scheduledDate: optionalDateSchema,
  actualStartDate: optionalDateSchema,
  completedDate: optionalDateSchema,
  workingDays: z.coerce.number().finite().min(0, 'Working days cannot be negative').optional(),
  assignedEmployeeIds: z.array(objectIdSchema).default([]),
  materials: z.array(workMaterialInputSchema).default([]),
  materialCost: z.coerce.number().finite().min(0, 'Material cost cannot be negative').default(0),
  materialCustomerCharge: z.coerce
    .number()
    .finite()
    .min(0, 'Customer material charge cannot be negative')
    .default(0),
  laborCharge: z.coerce.number().finite().min(0, 'Labour charge cannot be negative').default(0),
  otherCharges: z.coerce.number().finite().min(0, 'Other charges cannot be negative').default(0),
  discount: z.coerce.number().finite().min(0, 'Discount cannot be negative').default(0),
  notes: z
    .string()
    .trim()
    .max(1000, 'Notes cannot exceed 1000 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export const updateWorkSchema = createWorkSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided to update');

export const updateWorkStatusSchema = z.object({
  status: workStatusEnum,
  actualStartDate: optionalDateSchema,
  completedDate: optionalDateSchema,
  workingDays: z.coerce.number().finite().min(0, 'Working days cannot be negative').optional(),
  notes: z
    .string()
    .trim()
    .max(1000, 'Notes cannot exceed 1000 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export const assignWorkEmployeesSchema = z.object({
  employeeIds: z.array(objectIdSchema),
  notes: z
    .string()
    .trim()
    .max(300, 'Assignment note cannot exceed 300 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export const listWorksQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(['new', 'assigned', 'in_progress', 'completed', 'cancelled', 'all']).default('all'),
  customerId: objectIdSchema.optional(),
  employeeId: objectIdSchema.optional(),
  date: z.string().trim().optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  dateField: z.enum(['scheduled', 'registration', 'completed']).default('scheduled'),
  pendingPaymentsOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => val === true || val === 'true'),
  completedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => val === true || val === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const quickCompleteWorkSchema = z
  .object({
    customerId: objectIdSchema.optional(),
    newCustomer: z
      .object({
        name: z.string().trim().min(2, 'Client name must be at least 2 characters').max(120),
        phone: z
          .string()
          .trim()
          .regex(/^[0-9+\-\s()]{7,20}$/, 'Please provide a valid client phone number'),
      })
      .optional(),
    title: z
      .string()
      .trim()
      .min(2, 'Work title is required (min 2 characters)')
      .max(160),
    place: z
      .string()
      .trim()
      .min(2, 'Place / location is required (min 2 characters)')
      .max(300),
    workDate: optionalDateSchema,
    receivedAmount: z.coerce.number().finite().min(0, 'Received amount cannot be negative'),
    totalBillAmount: z.coerce.number().finite().min(0, 'Total bill cannot be negative').optional(),
    paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('cash'),
    transactionReference: z.string().trim().max(100).optional(),
    expenseAmount: z.coerce
      .number()
      .finite()
      .min(0, 'Expense amount cannot be negative')
      .default(0),
    expenseCategory: z.string().trim().default('other_expenses'),
    expenseDescription: z.string().trim().max(240).optional(),
    expensePaymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'cheque']).default('cash'),
    notes: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.customerId && !data.newCustomer) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Select an existing client or enter a new client name and phone',
        path: ['customerId'],
      });
    }
    if (
      data.totalBillAmount !== undefined &&
      data.totalBillAmount < data.receivedAmount
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Total bill cannot be less than money received',
        path: ['totalBillAmount'],
      });
    }
  });

export type CreateWorkInput = z.infer<typeof createWorkSchema>;
export type UpdateWorkInput = z.infer<typeof updateWorkSchema>;
export type UpdateWorkStatusInput = z.infer<typeof updateWorkStatusSchema>;
export type AssignWorkEmployeesInput = z.infer<typeof assignWorkEmployeesSchema>;
export type ListWorksQuery = z.infer<typeof listWorksQuerySchema>;
export type QuickCompleteWorkInput = z.infer<typeof quickCompleteWorkSchema>;
