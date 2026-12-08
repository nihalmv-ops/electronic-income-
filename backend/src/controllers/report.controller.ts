import type { Request, Response } from 'express';
import { getFinancialOverviewReport } from '../services/report.service';
import {
  generateCustomerPendingExcelBuffer,
  generateExpenseExcelBuffer,
  generateIncomeExcelBuffer,
  generateMonthlyReportPdf,
  generateSalaryExcelBuffer,
  generateYearlyReportPdf,
} from '../services/reportExport.service';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  FinancialReportQuery,
  MonthlyPdfExportQuery,
  YearlyPdfExportQuery,
} from '../validations/report.validation';

const EXCEL_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const getFinancialOverviewController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinancialReportQuery;
  const overview = await getFinancialOverviewReport(query);

  res.status(200).json({
    success: true,
    data: overview,
  });
});

export const exportMonthlyPdfController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as MonthlyPdfExportQuery;
  const { buffer, fileName } = await generateMonthlyReportPdf(query.month);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  res.status(200).send(buffer);
});

export const exportYearlyPdfController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as YearlyPdfExportQuery;
  const { buffer, fileName } = await generateYearlyReportPdf(query.year);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  res.status(200).send(buffer);
});

export const exportIncomeExcelController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinancialReportQuery;
  const { buffer, fileName } = await generateIncomeExcelBuffer(query);

  res.setHeader('Content-Type', EXCEL_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  res.status(200).send(buffer);
});

export const exportExpenseExcelController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinancialReportQuery;
  const { buffer, fileName } = await generateExpenseExcelBuffer(query);

  res.setHeader('Content-Type', EXCEL_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  res.status(200).send(buffer);
});

export const exportSalaryExcelController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinancialReportQuery;
  const { buffer, fileName } = await generateSalaryExcelBuffer(query);

  res.setHeader('Content-Type', EXCEL_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  res.status(200).send(buffer);
});

export const exportCustomerPendingExcelController = asyncHandler(
  async (_req: Request, res: Response) => {
    const { buffer, fileName } = await generateCustomerPendingExcelBuffer();

    res.setHeader('Content-Type', EXCEL_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', buffer.length);
    res.status(200).send(buffer);
  }
);
