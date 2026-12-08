import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { SIDEBAR_NAV_ITEMS } from './config/navigation';
import { AuthProvider } from './context/AuthContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { AttendancePage } from './pages/AttendancePage';
import { CustomerProfilePage } from './pages/CustomerProfilePage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { EmployeesPage } from './pages/EmployeesPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { IncomePage } from './pages/IncomePage';
import { LoginPage } from './pages/LoginPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { ReportsPage } from './pages/ReportsPage';
import { SalaryPaymentsPage } from './pages/SalaryPaymentsPage';
import { SignupPage } from './pages/SignupPage';
import { WorkDetailPage } from './pages/WorkDetailPage';
import { WorksPage } from './pages/WorksPage';

export function App() {
  const secondaryNavItems = SIDEBAR_NAV_ITEMS.filter(
    (item) =>
      item.path !== '/dashboard' &&
      item.path !== '/customers' &&
      item.path !== '/works' &&
      item.path !== '/income' &&
      item.path !== '/expenses' &&
      item.path !== '/employees' &&
      item.path !== '/attendance' &&
      item.path !== '/salary-payments' &&
      item.path !== '/reports'
  );

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:id" element={<CustomerProfilePage />} />
              <Route path="/works" element={<WorksPage />} />
              <Route path="/works/:id" element={<WorkDetailPage />} />
              <Route path="/income" element={<IncomePage />} />
              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/employees" element={<EmployeesPage />} />
              <Route path="/employees/:id" element={<EmployeeProfilePage />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/salary-payments" element={<SalaryPaymentsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              {secondaryNavItems.map((item) => (
                <Route
                  key={item.path}
                  path={item.path}
                  element={
                    <ModulePlaceholderPage title={item.label} description={item.description} />
                  }
                />
              ))}
            </Route>
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
