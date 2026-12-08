import { z } from 'zod';

export const dashboardQuerySchema = z.object({
  year: z.coerce
    .number()
    .int()
    .min(2000, 'Year must be 2000 or later')
    .max(2100, 'Year must be 2100 or earlier')
    .optional(),
});

export type DashboardQueryInput = z.infer<typeof dashboardQuerySchema>;
