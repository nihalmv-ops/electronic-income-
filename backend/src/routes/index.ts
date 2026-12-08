import { Router } from 'express';
import { attendanceRouter } from './attendance.routes';
import { authRouter } from './auth.routes';
import { customerRouter } from './customer.routes';
import { dashboardRouter } from './dashboard.routes';
import { employeeRouter } from './employee.routes';
import { expenseRouter } from './expense.routes';
import { healthRouter } from './health.routes';
import { incomeRouter } from './income.routes';
import { reportRouter } from './report.routes';
import { salaryRouter } from './salary.routes';
import { workRouter } from './work.routes';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Electrical Service Manager API v1',
    data: {
      version: '1.0.0',
      healthEndpoint: '/api/v1/health',
      endpoints: {
        auth: '/api/v1/auth',
        dashboard: '/api/v1/dashboard',
        customers: '/api/customers',
        works: '/api/works',
        employees: '/api/employees',
        attendance: '/api/attendance',
        salaries: '/api/salaries',
        income: '/api/income',
        expenses: '/api/expenses',
        reports: '/api/reports',
      },
    },
  });
});

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/customers', customerRouter);
apiRouter.use('/works', workRouter);
apiRouter.use('/employees', employeeRouter);
apiRouter.use('/attendance', attendanceRouter);
apiRouter.use('/salaries', salaryRouter);
apiRouter.use('/income', incomeRouter);
apiRouter.use('/expenses', expenseRouter);
apiRouter.use('/reports', reportRouter);
