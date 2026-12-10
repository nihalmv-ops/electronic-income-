import type { Request, Response } from 'express';
import {
  createEmployee,
  deleteEmployee,
  getEmployeeProfile,
  getEmployeeWorkHistory,
  listEmployees,
  updateEmployee,
  updateEmployeeStatus,
} from '../services/employee.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateEmployeeInput,
  ListEmployeesQuery,
  UpdateEmployeeInput,
  UpdateEmployeeStatusInput,
} from '../validations/employee.validation';

export const listEmployeesController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListEmployeesQuery;
  const items = await listEmployees(query);

  res.status(200).json({
    success: true,
    data: { items },
  });
});

export const getEmployeeProfileController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const profile = await getEmployeeProfile(id);

  res.status(200).json({
    success: true,
    data: profile,
  });
});

export const createEmployeeController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreateEmployeeInput;
    const employee = await createEmployee(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Employee added successfully',
      data: { employee },
    });
  }
);

export const updateEmployeeController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const { id } = req.params;
    const payload = req.body as UpdateEmployeeInput;
    const employee = await updateEmployee(id, payload);

    res.status(200).json({
      success: true,
      message: 'Employee updated successfully',
      data: { employee },
    });
  }
);

export const updateEmployeeStatusController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const { id } = req.params;
    const { isActive } = req.body as UpdateEmployeeStatusInput;
    const employee = await updateEmployeeStatus(id, isActive);

    res.status(200).json({
      success: true,
      message: `Employee marked ${isActive ? 'active' : 'inactive'}`,
      data: { employee },
    });
  }
);

export const getEmployeeWorksController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const history = await getEmployeeWorkHistory(id);

  res.status(200).json({
    success: true,
    data: history,
  });
});

export const deleteEmployeeController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const force = req.query.force === 'true' || req.query.force === '1';
  const result = await deleteEmployee(id, force);

  res.status(200).json({
    success: true,
    message: `Employee ${result.employeeCode} permanently deleted`,
    data: result,
  });
});
