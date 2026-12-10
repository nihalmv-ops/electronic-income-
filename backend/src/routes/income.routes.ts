import { Router } from 'express';
import {
  correctPaymentController,
  createPaymentController,
  getCustomerIncomeHistoryController,
  getIncomeByIdController,
  getIncomeReceiptController,
  getIncomeReceiptPdfController,
  getIncomeReportsController,
  getIncomeSummaryController,
  getWorkIncomeHistoryController,
  listIncomeController,
  permanentlyDeleteIncomeController,
  refundPaymentController,
  rejectDeleteIncomeController,
} from '../controllers/income.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  correctPaymentSchema,
  createPaymentSchema,
  incomeCustomerParamSchema,
  incomeIdParamSchema,
  incomeReportQuerySchema,
  incomeSummaryQuerySchema,
  incomeWorkParamSchema,
  listIncomeQuerySchema,
  refundPaymentSchema,
} from '../validations/income.validation';

export const incomeRouter = Router();

incomeRouter.use(requireAdminAuth);

incomeRouter.get(
  '/summary',
  validateRequest({ query: incomeSummaryQuerySchema }),
  getIncomeSummaryController
);
incomeRouter.get(
  '/reports',
  validateRequest({ query: incomeReportQuerySchema }),
  getIncomeReportsController
);
incomeRouter.get(
  '/customer/:customerId',
  validateRequest({ params: incomeCustomerParamSchema }),
  getCustomerIncomeHistoryController
);
incomeRouter.get(
  '/work/:workId',
  validateRequest({ params: incomeWorkParamSchema }),
  getWorkIncomeHistoryController
);

incomeRouter.post('/', validateRequest({ body: createPaymentSchema }), createPaymentController);
incomeRouter.get('/', validateRequest({ query: listIncomeQuerySchema }), listIncomeController);
incomeRouter.get('/:id', validateRequest({ params: incomeIdParamSchema }), getIncomeByIdController);
incomeRouter.get(
  '/:id/receipt',
  validateRequest({ params: incomeIdParamSchema }),
  getIncomeReceiptController
);
incomeRouter.get(
  '/:id/receipt/pdf',
  validateRequest({ params: incomeIdParamSchema }),
  getIncomeReceiptPdfController
);
incomeRouter.post(
  '/:id/correct',
  validateRequest({ params: incomeIdParamSchema, body: correctPaymentSchema }),
  correctPaymentController
);
incomeRouter.post(
  '/:id/refund',
  validateRequest({ params: incomeIdParamSchema, body: refundPaymentSchema }),
  refundPaymentController
);
incomeRouter.delete(
  '/:id',
  validateRequest({ params: incomeIdParamSchema }),
  rejectDeleteIncomeController
);
incomeRouter.delete(
  '/:id/permanent',
  validateRequest({ params: incomeIdParamSchema }),
  permanentlyDeleteIncomeController
);
