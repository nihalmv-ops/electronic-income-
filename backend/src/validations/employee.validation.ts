import mongoose from 'mongoose';
import { z } from 'zod';

const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

export const employeeIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid employee ID'),
});

export const listEmployeesQuerySchema = z.object({
  activeOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => val === true || val === 'true'),
  status: z.enum(['all', 'active', 'inactive']).optional(),
  salaryType: z.enum(['all', 'monthly', 'daily']).optional(),
  search: z.string().trim().optional(),
});

export const createEmployeeSchema = z
  .object({
    employeeCode: z.string().trim().toUpperCase().max(24).optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Employee name must be at least 2 characters')
      .max(120, 'Employee name cannot exceed 120 characters'),
    phone: z.string().trim().regex(PHONE_REGEX, 'Please provide a valid phone number'),
    email: z
      .string()
      .trim()
      .optional()
      .transform((val) => (val === '' ? undefined : val?.toLowerCase()))
      .refine(
        (val) => val === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        'Please provide a valid email address'
      ),
    address: z.string().trim().max(300).optional(),
    role: z
      .enum(['electrician', 'senior_electrician', 'helper', 'technician'])
      .default('electrician'),
    salaryType: z.enum(['monthly', 'daily']).default('monthly'),
    baseSalary: z.coerce.number().finite().min(0, 'Base salary cannot be negative').optional(),
    monthlySalary: z.coerce.number().finite().min(0, 'Monthly salary cannot be negative').optional(),
    dailyWage: z.coerce.number().finite().min(0, 'Daily wage cannot be negative').optional(),
    joiningDate: z.coerce.date().optional(),
    isActive: z.boolean().optional().default(true),
    notes: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    const resolvedBase =
      data.baseSalary ?? (data.salaryType === 'monthly' ? data.monthlySalary : data.dailyWage);
    if (resolvedBase === undefined || !Number.isFinite(resolvedBase) || resolvedBase < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a valid non-negative salary or daily wage amount',
        path: [data.salaryType === 'monthly' ? 'monthlySalary' : 'dailyWage'],
      });
    }
  });

export const updateEmployeeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Employee name must be at least 2 characters')
      .max(120, 'Employee name cannot exceed 120 characters')
      .optional(),
    phone: z.string().trim().regex(PHONE_REGEX, 'Please provide a valid phone number').optional(),
    email: z
      .union([z.string().trim(), z.literal('')])
      .optional()
      .transform((val) => (val === '' ? undefined : val?.toLowerCase()))
      .refine(
        (val) => val === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        'Please provide a valid email address'
      ),
    address: z.string().trim().max(300).optional(),
    role: z.enum(['electrician', 'senior_electrician', 'helper', 'technician']).optional(),
    salaryType: z.enum(['monthly', 'daily']).optional(),
    baseSalary: z.coerce.number().finite().min(0, 'Base salary cannot be negative').optional(),
    monthlySalary: z.coerce.number().finite().min(0, 'Monthly salary cannot be negative').optional(),
    dailyWage: z.coerce.number().finite().min(0, 'Daily wage cannot be negative').optional(),
    joiningDate: z.coerce.date().optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required to update employee',
  });

export const updateEmployeeStatusSchema = z.object({
  isActive: z.boolean(),
});

export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateEmployeeStatusInput = z.infer<typeof updateEmployeeStatusSchema>;
