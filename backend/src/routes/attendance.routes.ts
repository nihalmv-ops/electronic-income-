import { Router } from 'express';
import {
  bulkMarkAttendanceController,
  correctAttendanceController,
  deleteAttendanceController,
  getAttendanceReportsController,
  listAttendanceController,
  markAttendanceController,
} from '../controllers/attendance.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  attendanceIdParamSchema,
  attendanceReportQuerySchema,
  bulkMarkAttendanceSchema,
  correctAttendanceSchema,
  listAttendanceQuerySchema,
  markAttendanceSchema,
} from '../validations/attendance.validation';

export const attendanceRouter = Router();

attendanceRouter.use(requireAdminAuth);

attendanceRouter.get(
  '/',
  validateRequest({ query: listAttendanceQuerySchema }),
  listAttendanceController
);
attendanceRouter.get(
  '/reports',
  validateRequest({ query: attendanceReportQuerySchema }),
  getAttendanceReportsController
);
attendanceRouter.post(
  '/',
  validateRequest({ body: markAttendanceSchema }),
  markAttendanceController
);
attendanceRouter.post(
  '/bulk',
  validateRequest({ body: bulkMarkAttendanceSchema }),
  bulkMarkAttendanceController
);
attendanceRouter.put(
  '/:id',
  validateRequest({ params: attendanceIdParamSchema, body: correctAttendanceSchema }),
  correctAttendanceController
);
attendanceRouter.delete(
  '/:id',
  validateRequest({ params: attendanceIdParamSchema }),
  deleteAttendanceController
);
