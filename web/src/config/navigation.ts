import {
  BarChart3,
  CalendarCheck,
  CreditCard,
  LayoutDashboard,
  Receipt,
  Settings,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
    description: 'Financial overview, analytics charts, and recent activity',
  },
  {
    label: 'Customers',
    path: '/customers',
    icon: Users,
    description: 'Manually register and manage electrical service customers',
  },
  {
    label: 'Repair Works',
    path: '/works',
    icon: Wrench,
    description: 'Track electrical repair jobs, assignments, and billing status',
  },
  {
    label: 'Income',
    path: '/income',
    icon: TrendingUp,
    description: 'Record customer payments, receipts, and service revenue',
  },
  {
    label: 'Expenses',
    path: '/expenses',
    icon: Receipt,
    description: 'Log material purchases, tools, transport, and operating costs',
  },
  {
    label: 'Employees',
    path: '/employees',
    icon: UserCheck,
    description: 'Manage electricians, technicians, helpers, and pay rates',
  },
  {
    label: 'Attendance',
    path: '/attendance',
    icon: CalendarCheck,
    description: 'Mark daily staff attendance and overtime hours',
  },
  {
    label: 'Salary Payments',
    path: '/salary-payments',
    icon: CreditCard,
    description: 'Process monthly employee salary payouts and bonuses',
  },
  {
    label: 'Reports',
    path: '/reports',
    icon: BarChart3,
    description: 'Generate profit & loss, outstanding dues, and payroll reports',
  },
  {
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    description: 'Configure business profile and admin account security',
  },
];
