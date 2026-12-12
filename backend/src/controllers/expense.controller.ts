import type { Request, Response } from 'express';
import {
  archiveExpense,
  createExpense,
  createExpenseCategory,
  getExpenseById,
  getExpenseReceiptFile,
  getExpenseReport,
  getExpenseSummary,
  getWorkExpenseSummary,
  listExpenseCategories,
  listExpenses,
  permanentlyDeleteExpense,
  restoreExpense,
  updateExpense,
  updateExpenseCategory,
  uploadExpenseReceipt,
} from '../services/expense.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateExpenseCategoryInput,
  CreateExpenseInput,
  ExpenseReportQuery,
  ExpenseSummaryQuery,
  ListCategoriesQuery,
  ListExpensesQuery,
  UpdateExpenseCategoryInput,
  UpdateExpenseInput,
} from '../validations/expense.validation';

export const getExpenseSummaryController = asyncHandler(async (req: Request, res: Response) => {
  const { year } = req.query as unknown as ExpenseSummaryQuery;
  const summary = await getExpenseSummary(year);

  res.status(200).json({
    success: true,
    data: summary,
  });
});

export const getExpenseReportsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ExpenseReportQuery;
  const report = await getExpenseReport(query);

  res.status(200).json({
    success: true,
    data: report,
  });
});

export const listCategoriesController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListCategoriesQuery;
  const items = await listExpenseCategories(query);

  res.status(200).json({
    success: true,
    data: { items },
  });
});

export const createCategoryController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreateExpenseCategoryInput;
    const category = await createExpenseCategory(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Expense category created successfully',
      data: { category },
    });
  }
);

export const updateCategoryController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as UpdateExpenseCategoryInput;
  const category = await updateExpenseCategory(req.params.categoryId, payload);

  res.status(200).json({
    success: true,
    message: 'Expense category updated successfully',
    data: { category },
  });
});

export const createExpenseController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreateExpenseInput;
    const headerIdempotencyKey =
      typeof req.headers['idempotency-key'] === 'string'
        ? req.headers['idempotency-key']
        : undefined;

    const result = await createExpense(payload, req.admin.id, req.file, headerIdempotencyKey);

    res.status(201).json({
      success: true,
      message: 'Expense recorded successfully',
      data: result,
    });
  }
);

export const listExpensesController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListExpensesQuery;
  const result = await listExpenses(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getExpenseByIdController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getExpenseById(req.params.id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const updateExpenseController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as UpdateExpenseInput;
    const result = await updateExpense(req.params.id, payload, req.admin.id, req.file);

    res.status(200).json({
      success: true,
      message: 'Expense updated successfully',
      data: result,
    });
  }
);

export const uploadExpenseReceiptController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }
    if (!req.file) {
      throw new AppError('Please attach a JPG, PNG, or PDF receipt file', 400);
    }

    const result = await uploadExpenseReceipt(req.params.id, req.file, req.admin.id);

    res.status(200).json({
      success: true,
      message: 'Receipt uploaded successfully',
      data: result,
    });
  }
);

export const getExpenseReceiptController = asyncHandler(async (req: Request, res: Response) => {
  const { fileBuffer, attachment } = await getExpenseReceiptFile(req.params.id);
  const isDownload = req.query.download === '1' || req.query.download === 'true';

  res.setHeader('Content-Type', attachment.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `${isDownload ? 'attachment' : 'inline'}; filename="${attachment.originalName.replace(
      /"/g,
      ''
    )}"`
  );
  res.send(fileBuffer);
});

export const archiveExpenseController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = await archiveExpense(req.params.id, req.admin.id, reason);

    res.status(200).json({
      success: true,
      message: 'Expense archived and excluded from active reports',
      data: result,
    });
  }
);

export const restoreExpenseController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const result = await restoreExpense(req.params.id, req.admin.id);

    res.status(200).json({
      success: true,
      message: 'Expense restored to active records',
      data: result,
    });
  }
);

export const getWorkExpenseSummaryController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getWorkExpenseSummary(req.params.workId);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const permanentlyDeleteExpenseController = asyncHandler(
  async (req: Request, res: Response) => {
    const force = req.query.force === 'true' || req.query.force === '1';
    const result = await permanentlyDeleteExpense(req.params.id, force);

    res.status(200).json({
      success: true,
      message: `Expense ${result.expenseId} permanently deleted`,
      data: result,
    });
  }
);
