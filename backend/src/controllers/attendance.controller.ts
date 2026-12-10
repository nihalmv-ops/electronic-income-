import type { Request, Response } from 'express';
import {
  bulkMarkAttendance,
  correctAttendance,
  deleteAttendance,
  getAttendanceReports,
  listAttendance,
  markAttendance,
} from '../services/attendance.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  AttendanceReportQuery,
  BulkMarkAttendanceInput,
  CorrectAttendanceInput,
  ListAttendanceQuery,
  MarkAttendanceInput,
} from '../validations/attendance.validation';

export const listAttendanceController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListAttendanceQuery;
  const result = await listAttendance(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const markAttendanceController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as MarkAttendanceInput;
    const attendance = await markAttendance(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Attendance marked successfully',
      data: { attendance },
    });
  }
);

export const bulkMarkAttendanceController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as BulkMarkAttendanceInput;
    const result = await bulkMarkAttendance(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: `Marked attendance for ${result.createdCount} employee(s)`,
      data: result,
    });
  }
);

export const correctAttendanceController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const { id } = req.params;
    const payload = req.body as CorrectAttendanceInput;
    const attendance = await correctAttendance(id, payload, req.admin.id);

    res.status(200).json({
      success: true,
      message: 'Attendance corrected and audit log updated',
      data: { attendance },
    });
  }
);

export const getAttendanceReportsController = asyncHandler(
  async (req: Request, res: Response) => {
    const query = req.query as unknown as AttendanceReportQuery;
    const report = await getAttendanceReports(query);

    res.status(200).json({
      success: true,
      data: report,
    });
  }
);

export const deleteAttendanceController = asyncHandler(async (req: Request, res: Response) => {
  const force = req.query.force === 'true' || req.query.force === '1';
  const result = await deleteAttendance(req.params.id, force);

  res.status(200).json({
    success: true,
    message: `Attendance record for ${result.date} permanently deleted`,
    data: result,
  });
});
