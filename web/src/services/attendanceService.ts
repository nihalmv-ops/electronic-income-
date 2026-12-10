import type {
  AttendanceRecord,
  AttendanceReportResponse,
  AttendanceStatus,
} from '../types/payroll.types';
import { apiRequest } from './apiClient';

export const attendanceService = {
  async list(params: {
    month?: string;
    date?: string;
    employeeId?: string;
    status?: string;
  }) {
    const search = new URLSearchParams();
    if (params.month) search.set('month', params.month);
    if (params.date) search.set('date', params.date);
    if (params.employeeId) search.set('employeeId', params.employeeId);
    if (params.status && params.status !== 'all') search.set('status', params.status);

    const response = await apiRequest<{
      range: { startDate: string; endDate: string; label: string };
      counts: {
        total: number;
        present: number;
        absent: number;
        half_day: number;
        paid_leave: number;
        weekly_off: number;
      };
      items: AttendanceRecord[];
    }>(`/api/attendance?${search.toString()}`, { method: 'GET' });

    return response.data;
  },

  async markSingle(payload: {
    employeeId: string;
    date: string;
    status: Exclude<AttendanceStatus, 'leave'>;
    checkInTime?: string;
    checkOutTime?: string;
    overtimeHours?: number;
    notes?: string;
  }) {
    const response = await apiRequest<{ attendance: AttendanceRecord }>('/api/attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data.attendance;
  },

  async markBulk(payload: {
    date: string;
    entries: Array<{
      employeeId: string;
      status: Exclude<AttendanceStatus, 'leave'>;
      checkInTime?: string;
      checkOutTime?: string;
      overtimeHours?: number;
      notes?: string;
    }>;
  }) {
    const response = await apiRequest<{
      date: string;
      createdCount: number;
      skippedCount: number;
      createdItems: AttendanceRecord[];
      skipped: Array<{ employeeId: string; employeeName: string; reason: string }>;
    }>('/api/attendance/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async correct(
    attendanceId: string,
    payload: {
      status: Exclude<AttendanceStatus, 'leave'>;
      checkInTime?: string;
      checkOutTime?: string;
      overtimeHours?: number;
      notes?: string;
      reason: string;
    }
  ) {
    const response = await apiRequest<{ attendance: AttendanceRecord }>(
      `/api/attendance/${attendanceId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return response.data.attendance;
  },

  async getReports(params: {
    month?: string;
    year?: number;
    employeeId?: string;
  }): Promise<AttendanceReportResponse> {
    const search = new URLSearchParams();
    if (params.month) search.set('month', params.month);
    if (params.year) search.set('year', String(params.year));
    if (params.employeeId) search.set('employeeId', params.employeeId);

    const response = await apiRequest<AttendanceReportResponse>(
      `/api/attendance/reports?${search.toString()}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async delete(attendanceId: string, force = false): Promise<{ id: string; date: string }> {
    const response = await apiRequest<{ id: string; date: string }>(
      `/api/attendance/${attendanceId}?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },
};
