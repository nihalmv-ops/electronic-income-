import { Router } from 'express';
import { getDashboardSummaryController } from '../controllers/dashboard.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import { dashboardQuerySchema } from '../validations/dashboard.validation';

export const dashboardRouter = Router();

dashboardRouter.use(requireAdminAuth);

dashboardRouter.get(
  '/summary',
  validateRequest({ query: dashboardQuerySchema }),
  getDashboardSummaryController
);
