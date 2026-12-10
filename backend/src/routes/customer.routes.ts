import { Router } from 'express';
import {
  archiveCustomerController,
  createCustomerController,
  getCustomerPaymentsController,
  getCustomerProfileController,
  getCustomerWorksController,
  listCustomersController,
  permanentlyDeleteCustomerController,
  updateCustomerController,
} from '../controllers/customer.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  createCustomerSchema,
  customerHistoryQuerySchema,
  customerIdParamSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from '../validations/customer.validation';

export const customerRouter = Router();

customerRouter.use(requireAdminAuth);

customerRouter.post('/', validateRequest({ body: createCustomerSchema }), createCustomerController);
customerRouter.get('/', validateRequest({ query: listCustomersQuerySchema }), listCustomersController);
customerRouter.get(
  '/:id',
  validateRequest({ params: customerIdParamSchema }),
  getCustomerProfileController
);
customerRouter.put(
  '/:id',
  validateRequest({ params: customerIdParamSchema, body: updateCustomerSchema }),
  updateCustomerController
);
customerRouter.delete(
  '/:id',
  validateRequest({ params: customerIdParamSchema }),
  archiveCustomerController
);
customerRouter.delete(
  '/:id/permanent',
  validateRequest({ params: customerIdParamSchema }),
  permanentlyDeleteCustomerController
);
customerRouter.get(
  '/:id/works',
  validateRequest({ params: customerIdParamSchema, query: customerHistoryQuerySchema }),
  getCustomerWorksController
);
customerRouter.get(
  '/:id/payments',
  validateRequest({ params: customerIdParamSchema, query: customerHistoryQuerySchema }),
  getCustomerPaymentsController
);
