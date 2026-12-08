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
  search: z.string().trim().optional(),
});

export const createEmployeeSchema = z.object({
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
  baseSalary: z.coerce.number().finite().min(0, 'Base salary cannot be negative'),
  joiningDate: z.coerce.date().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
