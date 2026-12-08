import { Router } from 'express';
import {
  createEmployeeController,
  getEmployeeWorksController,
  listEmployeesController,
} from '../controllers/employee.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
} from '../validations/employee.validation';

export const employeeRouter = Router();

employeeRouter.use(requireAdminAuth);

employeeRouter.get('/', validateRequest({ query: listEmployeesQuerySchema }), listEmployeesController);
employeeRouter.post('/', validateRequest({ body: createEmployeeSchema }), createEmployeeController);
employeeRouter.get(
  '/:id/works',
  validateRequest({ params: employeeIdParamSchema }),
  getEmployeeWorksController
);
