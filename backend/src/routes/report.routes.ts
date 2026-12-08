import { Router } from 'express';
import {
  exportCustomerPendingExcelController,
  exportExpenseExcelController,
  exportIncomeExcelController,
  exportMonthlyPdfController,
  exportSalaryExcelController,
  exportYearlyPdfController,
  getFinancialOverviewController,
} from '../controllers/report.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  financialReportQuerySchema,
  monthlyPdfExportQuerySchema,
  yearlyPdfExportQuerySchema,
} from '../validations/report.validation';

export const reportRouter = Router();

reportRouter.use(requireAdminAuth);

reportRouter.get(
  '/overview',
  validateRequest({ query: financialReportQuerySchema }),
  getFinancialOverviewController
);

reportRouter.get(
  '/export/monthly/pdf',
  validateRequest({ query: monthlyPdfExportQuerySchema }),
  exportMonthlyPdfController
);
reportRouter.get(
  '/export/yearly/pdf',
  validateRequest({ query: yearlyPdfExportQuerySchema }),
  exportYearlyPdfController
);
reportRouter.get(
  '/export/income/excel',
  validateRequest({ query: financialReportQuerySchema }),
  exportIncomeExcelController
);
reportRouter.get(
  '/export/expenses/excel',
  validateRequest({ query: financialReportQuerySchema }),
  exportExpenseExcelController
);
reportRouter.get(
  '/export/salaries/excel',
  validateRequest({ query: financialReportQuerySchema }),
  exportSalaryExcelController
);
reportRouter.get('/export/customer-pending/excel', exportCustomerPendingExcelController);
