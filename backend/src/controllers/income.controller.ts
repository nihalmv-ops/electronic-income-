import type { Request, Response } from 'express';
import { getCustomerPayments } from '../services/customer.service';
import {
  correctPayment,
  createPayment,
  getIncomeById,
  getIncomeReceiptData,
  getIncomeReport,
  getIncomeSummary,
  getWorkPaymentsSummary,
  listIncome,
  permanentlyDeleteIncome,
  refundPayment,
} from '../services/income.service';
import { generateReceiptPdfBuffer } from '../services/pdfReceipt.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CorrectPaymentInput,
  CreatePaymentInput,
  IncomeReportQuery,
  IncomeSummaryQuery,
  ListIncomeQuery,
  RefundPaymentInput,
} from '../validations/income.validation';

export const getIncomeSummaryController = asyncHandler(async (req: Request, res: Response) => {
  const { year } = req.query as unknown as IncomeSummaryQuery;
  const summary = await getIncomeSummary(year);

  res.status(200).json({
    success: true,
    data: summary,
  });
});

export const getIncomeReportsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as IncomeReportQuery;
  const report = await getIncomeReport(query);

  res.status(200).json({
    success: true,
    data: report,
  });
});

export const createPaymentController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreatePaymentInput;
    const headerIdempotencyKey =
      typeof req.headers['idempotency-key'] === 'string'
        ? req.headers['idempotency-key']
        : undefined;

    const result = await createPayment(payload, req.admin.id, headerIdempotencyKey);

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: result,
    });
  }
);

export const listIncomeController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListIncomeQuery;
  const result = await listIncome(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getIncomeByIdController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getIncomeById(req.params.id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getIncomeReceiptController = asyncHandler(async (req: Request, res: Response) => {
  const receipt = await getIncomeReceiptData(req.params.id);

  res.status(200).json({
    success: true,
    data: receipt,
  });
});

export const getIncomeReceiptPdfController = asyncHandler(async (req: Request, res: Response) => {
  const receipt = await getIncomeReceiptData(req.params.id);
  const pdfBuffer = await generateReceiptPdfBuffer(receipt);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${receipt.payment.receiptNumber}.pdf"`
  );
  res.setHeader('Content-Length', String(pdfBuffer.length));
  res.status(200).send(pdfBuffer);
});

export const correctPaymentController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CorrectPaymentInput;
    const result = await correctPayment(req.params.id, payload, req.admin.id);

    res.status(200).json({
      success: true,
      message: 'Payment corrected and logged in audit history',
      data: result,
    });
  }
);

export const refundPaymentController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as RefundPaymentInput;
    const result = await refundPayment(req.params.id, payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Refund processed and logged in audit history',
      data: result,
    });
  }
);

export const getCustomerIncomeHistoryController = asyncHandler(
  async (req: Request, res: Response) => {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(100, Number(req.query.limit) || 10);
    const result = await getCustomerPayments(req.params.customerId, { page, limit });

    res.status(200).json({
      success: true,
      data: result,
    });
  }
);

export const getWorkIncomeHistoryController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getWorkPaymentsSummary(req.params.workId);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const rejectDeleteIncomeController = asyncHandler(async (_req: Request, _res: Response) => {
  throw new AppError(
    'Financial records cannot be deleted silently. Use authorized correction or refund endpoints.',
    405
  );
});

export const permanentlyDeleteIncomeController = asyncHandler(
  async (req: Request, res: Response) => {
    const force = req.query.force === 'true' || req.query.force === '1';
    const result = await permanentlyDeleteIncome(req.params.id, force);

    res.status(200).json({
      success: true,
      message: `Income record ${result.receiptNumber} permanently deleted`,
      data: result,
    });
  }
);
