import type { Request, Response } from 'express';
import type {
  AssignWorkEmployeesInput,
  CreateWorkInput,
  ListWorksQuery,
  QuickCompleteWorkInput,
  UpdateWorkInput,
  UpdateWorkStatusInput,
} from '../validations/work.validation';
import {
  assignWorkEmployees,
  createWork,
  deleteWork,
  getWorkById,
  getWorkProfitDetails,
  listWorks,
  quickCompleteWork,
  updateWork,
  updateWorkStatus,
} from '../services/work.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

export const createWorkController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreateWorkInput;
    const result = await createWork(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Repair work registered successfully',
      data: result,
    });
  }
);

export const listWorksController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListWorksQuery;
  const result = await listWorks(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getWorkByIdController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getWorkById(req.params.id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getWorkHistoryController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getWorkById(req.params.id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getWorkProfitController = asyncHandler(async (req: Request, res: Response) => {
  const result = await getWorkProfitDetails(req.params.id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const updateWorkController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as UpdateWorkInput;
  const result = await updateWork(req.params.id, payload);

  res.status(200).json({
    success: true,
    message: 'Repair work updated successfully',
    data: result,
  });
});

export const updateWorkStatusController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as UpdateWorkStatusInput;
  const result = await updateWorkStatus(req.params.id, payload);

  res.status(200).json({
    success: true,
    message: 'Work status updated successfully',
    data: result,
  });
});

export const assignWorkEmployeesController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as AssignWorkEmployeesInput;
  const result = await assignWorkEmployees(req.params.id, payload);

  res.status(200).json({
    success: true,
    message: 'Employee assignments updated successfully',
    data: result,
  });
});

export const deleteWorkController = asyncHandler(async (req: Request, res: Response) => {
  const force = req.query.force === 'true' || req.query.force === '1';
  const result = await deleteWork(req.params.id, force);

  res.status(200).json({
    success: true,
    message: `Repair work ${result.workNumber} deleted successfully`,
    data: result,
  });
});

export const quickCompleteWorkController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as QuickCompleteWorkInput;
    const result = await quickCompleteWork(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: `Job ${result.work.workNumber} recorded with income, expenses & profit calculation`,
      data: result,
    });
  }
);
