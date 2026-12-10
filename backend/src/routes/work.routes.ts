import { Router } from 'express';
import {
  assignWorkEmployeesController,
  createWorkController,
  deleteWorkController,
  getWorkByIdController,
  getWorkHistoryController,
  getWorkProfitController,
  listWorksController,
  quickCompleteWorkController,
  updateWorkController,
  updateWorkStatusController,
} from '../controllers/work.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  assignWorkEmployeesSchema,
  createWorkSchema,
  listWorksQuerySchema,
  quickCompleteWorkSchema,
  updateWorkSchema,
  updateWorkStatusSchema,
  workIdParamSchema,
} from '../validations/work.validation';

export const workRouter = Router();

workRouter.use(requireAdminAuth);

workRouter.post('/', validateRequest({ body: createWorkSchema }), createWorkController);
workRouter.post(
  '/quick-complete',
  validateRequest({ body: quickCompleteWorkSchema }),
  quickCompleteWorkController
);
workRouter.get('/', validateRequest({ query: listWorksQuerySchema }), listWorksController);
workRouter.get('/:id', validateRequest({ params: workIdParamSchema }), getWorkByIdController);
workRouter.get('/:id/history', validateRequest({ params: workIdParamSchema }), getWorkHistoryController);
workRouter.get('/:id/profit', validateRequest({ params: workIdParamSchema }), getWorkProfitController);
workRouter.put(
  '/:id',
  validateRequest({ params: workIdParamSchema, body: updateWorkSchema }),
  updateWorkController
);
workRouter.patch(
  '/:id/status',
  validateRequest({ params: workIdParamSchema, body: updateWorkStatusSchema }),
  updateWorkStatusController
);
workRouter.put(
  '/:id/employees',
  validateRequest({ params: workIdParamSchema, body: assignWorkEmployeesSchema }),
  assignWorkEmployeesController
);
workRouter.patch(
  '/:id/employees',
  validateRequest({ params: workIdParamSchema, body: assignWorkEmployeesSchema }),
  assignWorkEmployeesController
);
workRouter.delete('/:id', validateRequest({ params: workIdParamSchema }), deleteWorkController);
