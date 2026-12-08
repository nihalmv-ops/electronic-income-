import type { Request, Response } from 'express';
import { getDashboardSummary } from '../services/dashboard.service';
import { asyncHandler } from '../utils/asyncHandler';
import type { DashboardQueryInput } from '../validations/dashboard.validation';

export const getDashboardSummaryController = asyncHandler(async (req: Request, res: Response) => {
  const { year } = req.query as unknown as DashboardQueryInput;
  const summary = await getDashboardSummary(year);

  res.status(200).json({
    success: true,
    data: summary,
  });
});
