import { Router } from 'express';
import {
  archiveExpenseController,
  createCategoryController,
  createExpenseController,
  getExpenseByIdController,
  getExpenseReceiptController,
  getExpenseReportsController,
  getExpenseSummaryController,
  getWorkExpenseSummaryController,
  listCategoriesController,
  listExpensesController,
  permanentlyDeleteExpenseController,
  restoreExpenseController,
  updateCategoryController,
  updateExpenseController,
  uploadExpenseReceiptController,
} from '../controllers/expense.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import { receiptUploadMiddleware } from '../utils/receiptStorage';
import {
  createExpenseCategorySchema,
  createExpenseSchema,
  expenseCategoryIdParamSchema,
  expenseIdParamSchema,
  expenseReportQuerySchema,
  expenseSummaryQuerySchema,
  expenseWorkParamSchema,
  listCategoriesQuerySchema,
  listExpensesQuerySchema,
  updateExpenseCategorySchema,
  updateExpenseSchema,
} from '../validations/expense.validation';

export const expenseRouter = Router();

expenseRouter.use(requireAdminAuth);

expenseRouter.get(
  '/summary',
  validateRequest({ query: expenseSummaryQuerySchema }),
  getExpenseSummaryController
);
expenseRouter.get(
  '/reports',
  validateRequest({ query: expenseReportQuerySchema }),
  getExpenseReportsController
);
expenseRouter.get(
  '/categories',
  validateRequest({ query: listCategoriesQuerySchema }),
  listCategoriesController
);
expenseRouter.post(
  '/categories',
  validateRequest({ body: createExpenseCategorySchema }),
  createCategoryController
);
expenseRouter.put(
  '/categories/:categoryId',
  validateRequest({ params: expenseCategoryIdParamSchema, body: updateExpenseCategorySchema }),
  updateCategoryController
);
expenseRouter.get(
  '/work/:workId',
  validateRequest({ params: expenseWorkParamSchema }),
  getWorkExpenseSummaryController
);

expenseRouter.post(
  '/',
  receiptUploadMiddleware.single('receipt'),
  validateRequest({ body: createExpenseSchema }),
  createExpenseController
);
expenseRouter.get('/', validateRequest({ query: listExpensesQuerySchema }), listExpensesController);
expenseRouter.get('/:id', validateRequest({ params: expenseIdParamSchema }), getExpenseByIdController);
expenseRouter.put(
  '/:id',
  receiptUploadMiddleware.single('receipt'),
  validateRequest({ params: expenseIdParamSchema, body: updateExpenseSchema }),
  updateExpenseController
);
expenseRouter.post(
  '/:id/receipt',
  validateRequest({ params: expenseIdParamSchema }),
  receiptUploadMiddleware.single('receipt'),
  uploadExpenseReceiptController
);
expenseRouter.get(
  '/:id/receipt',
  validateRequest({ params: expenseIdParamSchema }),
  getExpenseReceiptController
);
expenseRouter.delete(
  '/:id',
  validateRequest({ params: expenseIdParamSchema }),
  archiveExpenseController
);
expenseRouter.delete(
  '/:id/permanent',
  validateRequest({ params: expenseIdParamSchema }),
  permanentlyDeleteExpenseController
);
expenseRouter.post(
  '/:id/restore',
  validateRequest({ params: expenseIdParamSchema }),
  restoreExpenseController
);
