import type { Request, Response } from 'express';
import {
  adjustSalaryRecord,
  calculateSalaryPreview,
  cancelSalaryPayment,
  deleteSalaryPayment,
  deleteSalaryRecord,
  generateMonthlySalary,
  getSalaryReceiptData,
  getSalaryReceiptPdf,
  getSalaryReports,
  listSalaryPayments,
  listSalaryRecords,
  recordSalaryPayment,
} from '../services/salary.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  AdjustSalaryRecordInput,
  CalculateSalaryInput,
  CancelSalaryPaymentInput,
  CreateSalaryPaymentInput,
  GenerateSalaryInput,
  ListSalariesQuery,
  ListSalaryPaymentsQuery,
  SalaryReportQuery,
} from '../validations/salary.validation';

export const calculateSalaryController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as CalculateSalaryInput;
  const calculation = await calculateSalaryPreview(payload);

  res.status(200).json({
    success: true,
    data: { calculation },
  });
});

export const generateSalaryController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as GenerateSalaryInput;
    const salaryRecord = await generateMonthlySalary(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Monthly salary record generated successfully',
      data: { salaryRecord },
    });
  }
);

export const adjustSalaryRecordController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const { id } = req.params;
    const payload = req.body as AdjustSalaryRecordInput;
    const salaryRecord = await adjustSalaryRecord(id, payload, req.admin.id);

    res.status(200).json({
      success: true,
      message: 'Salary record adjusted successfully',
      data: { salaryRecord },
    });
  }
);

export const listSalaryRecordsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListSalariesQuery;
  const result = await listSalaryRecords(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const recordSalaryPaymentController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreateSalaryPaymentInput;
    const result = await recordSalaryPayment(payload, req.admin.id);

    res.status(result.duplicatePrevented ? 200 : 201).json({
      success: true,
      message: result.duplicatePrevented
        ? 'Duplicate payment prevented; returning existing salary payment'
        : 'Salary payment recorded and linked to business expenses',
      data: result,
    });
  }
);

export const cancelSalaryPaymentController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const { id } = req.params;
    const payload = req.body as CancelSalaryPaymentInput;
    const payment = await cancelSalaryPayment(id, payload, req.admin.id);

    res.status(200).json({
      success: true,
      message: 'Salary payment cancelled and linked expense archived',
      data: { payment },
    });
  }
);

export const listSalaryPaymentsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListSalaryPaymentsQuery;
  const result = await listSalaryPayments(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getSalaryReportsController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as SalaryReportQuery;
  const report = await getSalaryReports(query);

  res.status(200).json({
    success: true,
    data: report,
  });
});

export const getSalaryReceiptController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const receipt = await getSalaryReceiptData(id);

  res.status(200).json({
    success: true,
    data: { receipt },
  });
});

export const getSalaryReceiptPdfController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { buffer, fileName } = await getSalaryReceiptPdf(id);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  res.status(200).send(buffer);
});

export const deleteSalaryRecordController = asyncHandler(async (req: Request, res: Response) => {
  const force = req.query.force === 'true' || req.query.force === '1';
  const result = await deleteSalaryRecord(req.params.id, force);

  res.status(200).json({
    success: true,
    message: `Salary record ${result.salaryId} permanently deleted`,
    data: result,
  });
});

export const deleteSalaryPaymentController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const force = req.query.force === 'true' || req.query.force === '1';
    const result = await deleteSalaryPayment(req.params.id, force, req.admin?.id);

    res.status(200).json({
      success: true,
      message: `Salary voucher ${result.paymentId} permanently deleted`,
      data: result,
    });
  }
);
