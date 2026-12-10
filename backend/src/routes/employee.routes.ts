import { Router } from 'express';
import {
  createEmployeeController,
  deleteEmployeeController,
  getEmployeeProfileController,
  getEmployeeWorksController,
  listEmployeesController,
  updateEmployeeController,
  updateEmployeeStatusController,
} from '../controllers/employee.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
} from '../validations/employee.validation';

export const employeeRouter = Router();

employeeRouter.use(requireAdminAuth);

employeeRouter.get('/', validateRequest({ query: listEmployeesQuerySchema }), listEmployeesController);
employeeRouter.post('/', validateRequest({ body: createEmployeeSchema }), createEmployeeController);
employeeRouter.get(
  '/:id',
  validateRequest({ params: employeeIdParamSchema }),
  getEmployeeProfileController
);
employeeRouter.put(
  '/:id',
  validateRequest({ params: employeeIdParamSchema, body: updateEmployeeSchema }),
  updateEmployeeController
);
employeeRouter.patch(
  '/:id/status',
  validateRequest({ params: employeeIdParamSchema, body: updateEmployeeStatusSchema }),
  updateEmployeeStatusController
);
employeeRouter.get(
  '/:id/works',
  validateRequest({ params: employeeIdParamSchema }),
  getEmployeeWorksController
);
employeeRouter.delete(
  '/:id',
  validateRequest({ params: employeeIdParamSchema }),
  deleteEmployeeController
);
