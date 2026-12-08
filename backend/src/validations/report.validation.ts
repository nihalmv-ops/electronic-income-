import { z } from 'zod';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const financialReportQuerySchema = z
  .object({
    preset: z
      .enum([
        'today',
        'this_week',
        'this_month',
        'previous_month',
        'this_year',
        'previous_year',
        'custom',
      ])
      .optional()
      .default('this_month'),
    startDate: z
      .string()
      .trim()
      .regex(DATE_REGEX, 'startDate must follow YYYY-MM-DD format')
      .optional(),
    endDate: z
      .string()
      .trim()
      .regex(DATE_REGEX, 'endDate must follow YYYY-MM-DD format')
      .optional(),
    month: z
      .string()
      .trim()
      .regex(MONTH_REGEX, 'month must follow YYYY-MM format')
      .optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.startDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startDate must be on or before endDate',
        path: ['startDate'],
      });
    }
  });

export const monthlyPdfExportQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(MONTH_REGEX, 'month must follow YYYY-MM format')
    .optional(),
});

export const yearlyPdfExportQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type FinancialReportQuery = z.infer<typeof financialReportQuerySchema>;
export type MonthlyPdfExportQuery = z.infer<typeof monthlyPdfExportQuerySchema>;
export type YearlyPdfExportQuery = z.infer<typeof yearlyPdfExportQuerySchema>;
