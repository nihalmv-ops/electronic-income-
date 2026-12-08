import type { Request, Response } from 'express';
import {
  createEmployee,
  getEmployeeWorkHistory,
  listEmployees,
} from '../services/employee.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type { CreateEmployeeInput, ListEmployeesQuery } from '../validations/employee.validation';

export const listEmployeesController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListEmployeesQuery;
  const items = await listEmployees(query);

  res.status(200).json({
    success: true,
    data: { items },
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

export const getEmployeeWorksController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const history = await getEmployeeWorkHistory(id);

  res.status(200).json({
    success: true,
    data: history,
  });
});
