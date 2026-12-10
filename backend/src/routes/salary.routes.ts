import { Router } from 'express';
import {
  adjustSalaryRecordController,
  calculateSalaryController,
  cancelSalaryPaymentController,
  deleteSalaryPaymentController,
  deleteSalaryRecordController,
  generateSalaryController,
  getSalaryReceiptController,
  getSalaryReceiptPdfController,
  getSalaryReportsController,
  listSalaryPaymentsController,
  listSalaryRecordsController,
  recordSalaryPaymentController,
} from '../controllers/salary.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  adjustSalaryRecordSchema,
  calculateSalarySchema,
  cancelSalaryPaymentSchema,
  createSalaryPaymentSchema,
  generateSalarySchema,
  listSalariesQuerySchema,
  listSalaryPaymentsQuerySchema,
  salaryPaymentIdParamSchema,
  salaryRecordIdParamSchema,
  salaryReportQuerySchema,
} from '../validations/salary.validation';

export const salaryRouter = Router();

salaryRouter.use(requireAdminAuth);

salaryRouter.get(
  '/',
  validateRequest({ query: listSalariesQuerySchema }),
  listSalaryRecordsController
);
salaryRouter.post(
  '/calculate',
  validateRequest({ body: calculateSalarySchema }),
  calculateSalaryController
);
salaryRouter.post(
  '/generate',
  validateRequest({ body: generateSalarySchema }),
  generateSalaryController
);
salaryRouter.get(
  '/payments',
  validateRequest({ query: listSalaryPaymentsQuerySchema }),
  listSalaryPaymentsController
);
salaryRouter.post(
  '/payments',
  validateRequest({ body: createSalaryPaymentSchema }),
  recordSalaryPaymentController
);
salaryRouter.post(
  '/payments/:id/cancel',
  validateRequest({ params: salaryPaymentIdParamSchema, body: cancelSalaryPaymentSchema }),
  cancelSalaryPaymentController
);
salaryRouter.get(
  '/payments/:id/receipt',
  validateRequest({ params: salaryPaymentIdParamSchema }),
  getSalaryReceiptController
);
salaryRouter.get(
  '/payments/:id/receipt/pdf',
  validateRequest({ params: salaryPaymentIdParamSchema }),
  getSalaryReceiptPdfController
);
salaryRouter.delete(
  '/payments/:id',
  validateRequest({ params: salaryPaymentIdParamSchema }),
  deleteSalaryPaymentController
);
salaryRouter.get(
  '/reports',
  validateRequest({ query: salaryReportQuerySchema }),
  getSalaryReportsController
);
salaryRouter.put(
  '/:id',
  validateRequest({ params: salaryRecordIdParamSchema, body: adjustSalaryRecordSchema }),
  adjustSalaryRecordController
);
salaryRouter.delete(
  '/:id',
  validateRequest({ params: salaryRecordIdParamSchema }),
  deleteSalaryRecordController
);
