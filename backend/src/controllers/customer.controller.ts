import type { Request, Response } from 'express';
import {
  archiveCustomer,
  createCustomer,
  getCustomerPayments,
  getCustomerProfile,
  getCustomerWorks,
  listCustomers,
  permanentlyDeleteCustomer,
  updateCustomer,
} from '../services/customer.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateCustomerInput,
  CustomerHistoryQuery,
  ListCustomersQuery,
  UpdateCustomerInput,
} from '../validations/customer.validation';

export const createCustomerController = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.admin) {
      throw new AppError('Authentication required', 401);
    }

    const payload = req.body as CreateCustomerInput;
    const customer = await createCustomer(payload, req.admin.id);

    res.status(201).json({
      success: true,
      message: 'Customer registered successfully',
      data: { customer },
    });
  }
);

export const listCustomersController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListCustomersQuery;
  const result = await listCustomers(query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getCustomerProfileController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const profile = await getCustomerProfile(id);

  res.status(200).json({
    success: true,
    data: profile,
  });
});

export const updateCustomerController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = req.body as UpdateCustomerInput;
  const customer = await updateCustomer(id, payload);

  res.status(200).json({
    success: true,
    message: 'Customer updated successfully',
    data: { customer },
  });
});

export const archiveCustomerController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const customer = await archiveCustomer(id);

  res.status(200).json({
    success: true,
    message: 'Customer archived successfully. Repair and payment history preserved.',
    data: { customer },
  });
});

export const permanentlyDeleteCustomerController = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const force = req.query.force === 'true' || req.query.force === '1';
    const result = await permanentlyDeleteCustomer(id, force);

    res.status(200).json({
      success: true,
      message: `Customer ${result.customerId} permanently deleted`,
      data: result,
    });
  }
);

export const getCustomerWorksController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const query = req.query as unknown as CustomerHistoryQuery;
  const works = await getCustomerWorks(id, query);

  res.status(200).json({
    success: true,
    data: works,
  });
});

export const getCustomerPaymentsController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const query = req.query as unknown as CustomerHistoryQuery;
  const payments = await getCustomerPayments(id, query);

  res.status(200).json({
    success: true,
    data: payments,
  });
});
