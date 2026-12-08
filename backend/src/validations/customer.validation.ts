import mongoose from 'mongoose';
import { z } from 'zod';
import { normalizePhoneDigits } from '../models';

const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine(
    (val) =>
      val === undefined ||
      (PHONE_REGEX.test(val) &&
        normalizePhoneDigits(val).length >= 7 &&
        normalizePhoneDigits(val).length <= 15),
    'Alternate phone number must contain 7 to 15 digits'
  );

const optionalEmailSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val?.toLowerCase()))
  .refine(
    (val) => val === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
    'Please provide a valid email address'
  );

export const customerIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid customer ID'),
});

export const createCustomerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name cannot exceed 120 characters'),
  phone: z
    .string()
    .trim()
    .regex(PHONE_REGEX, 'Please provide a valid phone number')
    .refine(
      (val) => {
        const digits = normalizePhoneDigits(val);
        return digits.length >= 7 && digits.length <= 15;
      },
      'Phone number must contain between 7 and 15 digits'
    ),
  alternatePhone: optionalPhoneSchema,
  email: optionalEmailSchema,
  address: z
    .string()
    .trim()
    .min(3, 'Full address must be at least 3 characters')
    .max(300, 'Full address cannot exceed 300 characters'),
  location: z
    .string()
    .trim()
    .min(2, 'Place / location must be at least 2 characters')
    .max(120, 'Place / location cannot exceed 120 characters'),
  notes: z
    .string()
    .trim()
    .max(1000, 'Notes cannot exceed 1000 characters')
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export const updateCustomerSchema = createCustomerSchema
  .partial()
  .extend({
    isArchived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided to update');

export const listCustomersQuerySchema = z.object({
  search: z.string().trim().optional(),
  location: z.string().trim().optional(),
  pendingOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => val === true || val === 'true'),
  status: z.enum(['active', 'archived', 'all']).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const customerHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;
export type CustomerHistoryQuery = z.infer<typeof customerHistoryQuerySchema>;
