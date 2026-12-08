export const BUSINESS_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_STRING = '+05:30';
export const IST_OFFSET_MS = 330 * 60 * 1000;

export type ReportDatePreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'previous_year'
  | 'custom';

export interface ResolvedIstDateRange {
  preset: ReportDatePreset;
  start: Date;
  end: Date; // exclusive upper bound
  startLabel: string; // YYYY-MM-DD in IST
  endLabel: string; // YYYY-MM-DD in IST (inclusive)
  month: string; // YYYY-MM in IST
  year: number;
  label: string;
}

export function getIstCalendarParts(date: Date = new Date()): {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  isoDate: string;
  monthStr: string;
} {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const dayOfWeek = shifted.getUTCDay();
  const monthStr = `${year}-${String(month).padStart(2, '0')}`;
  const isoDate = `${monthStr}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dayOfWeek, isoDate, monthStr };
}

export function istStartOfDayUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

export function parseIstDateInput(value: string, endOfDayExclusive = false): Date {
  const isoOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (isoOnly) {
    const year = Number(isoOnly[1]);
    const month = Number(isoOnly[2]);
    const day = Number(isoOnly[3]);
    return istStartOfDayUtc(year, month, endOfDayExclusive ? day + 1 : day);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date value: ${value}`);
  }
  const parts = getIstCalendarParts(parsed);
  return istStartOfDayUtc(parts.year, parts.month, endOfDayExclusive ? parts.day + 1 : parts.day);
}

export function formatIstDateLabel(date: Date): string {
  return getIstCalendarParts(date).isoDate;
}

export function getIstMonthBoundaries(monthStr: string): {
  year: number;
  month: number;
  daysInMonth: number;
  start: Date;
  end: Date;
  startLabel: string;
  endLabel: string;
} {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = istStartOfDayUtc(year, month, 1);
  const end = istStartOfDayUtc(year, month + 1, 1);
  return {
    year,
    month,
    daysInMonth,
    start,
    end,
    startLabel: `${year}-${String(month).padStart(2, '0')}-01`,
    endLabel: `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`,
  };
}

export function getIstYearBoundaries(year: number): {
  start: Date;
  end: Date;
  startLabel: string;
  endLabel: string;
} {
  return {
    start: istStartOfDayUtc(year, 1, 1),
    end: istStartOfDayUtc(year + 1, 1, 1),
    startLabel: `${year}-01-01`,
    endLabel: `${year}-12-31`,
  };
}

export function resolveReportDateRange(params: {
  preset?: ReportDatePreset;
  startDate?: string;
  endDate?: string;
  month?: string;
  year?: number;
  now?: Date;
}): ResolvedIstDateRange {
  const nowParts = getIstCalendarParts(params.now ?? new Date());
  const preset: ReportDatePreset = params.preset ?? 'this_month';

  if (preset === 'today') {
    const start = istStartOfDayUtc(nowParts.year, nowParts.month, nowParts.day);
    const end = istStartOfDayUtc(nowParts.year, nowParts.month, nowParts.day + 1);
    return {
      preset,
      start,
      end,
      startLabel: nowParts.isoDate,
      endLabel: nowParts.isoDate,
      month: nowParts.monthStr,
      year: nowParts.year,
      label: `Today (${nowParts.isoDate})`,
    };
  }

  if (preset === 'this_week') {
    // Monday-based week in Asia/Kolkata
    const diffToMonday = nowParts.dayOfWeek === 0 ? -6 : 1 - nowParts.dayOfWeek;
    const mondayDay = nowParts.day + diffToMonday;
    const start = istStartOfDayUtc(nowParts.year, nowParts.month, mondayDay);
    const end = istStartOfDayUtc(nowParts.year, nowParts.month, mondayDay + 7);
    const startLabel = formatIstDateLabel(start);
    const endLabel = formatIstDateLabel(new Date(end.getTime() - 1));
    return {
      preset,
      start,
      end,
      startLabel,
      endLabel,
      month: nowParts.monthStr,
      year: nowParts.year,
      label: `This Week (${startLabel} to ${endLabel})`,
    };
  }

  if (preset === 'previous_month') {
    const prevYear = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
    const prevMonth = nowParts.month === 1 ? 12 : nowParts.month - 1;
    const prevMonthStr = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    const b = getIstMonthBoundaries(prevMonthStr);
    return {
      preset,
      start: b.start,
      end: b.end,
      startLabel: b.startLabel,
      endLabel: b.endLabel,
      month: prevMonthStr,
      year: prevYear,
      label: `Previous Month (${prevMonthStr})`,
    };
  }

  if (preset === 'this_year') {
    const y = params.year ?? nowParts.year;
    const b = getIstYearBoundaries(y);
    return {
      preset,
      start: b.start,
      end: b.end,
      startLabel: b.startLabel,
      endLabel: b.endLabel,
      month: params.month ?? nowParts.monthStr,
      year: y,
      label: `Year ${y}`,
    };
  }

  if (preset === 'previous_year') {
    const prevYear = nowParts.year - 1;
    const b = getIstYearBoundaries(prevYear);
    return {
      preset,
      start: b.start,
      end: b.end,
      startLabel: b.startLabel,
      endLabel: b.endLabel,
      month: `${prevYear}-12`,
      year: prevYear,
      label: `Previous Year (${prevYear})`,
    };
  }

  if (preset === 'custom' && (params.startDate || params.endDate)) {
    const start = params.startDate
      ? parseIstDateInput(params.startDate, false)
      : istStartOfDayUtc(nowParts.year, nowParts.month, 1);
    const end = params.endDate
      ? parseIstDateInput(params.endDate, true)
      : istStartOfDayUtc(nowParts.year, nowParts.month, nowParts.day + 1);
    const startLabel = formatIstDateLabel(start);
    const endLabel = formatIstDateLabel(new Date(end.getTime() - 1));
    const startParts = getIstCalendarParts(start);
    return {
      preset,
      start,
      end,
      startLabel,
      endLabel,
      month: params.month ?? startParts.monthStr,
      year: params.year ?? startParts.year,
      label: `${startLabel} to ${endLabel}`,
    };
  }

  // Default: 'this_month' (or explicit month param if provided)
  const targetMonth = params.month ?? nowParts.monthStr;
  const b = getIstMonthBoundaries(targetMonth);
  return {
    preset: 'this_month',
    start: b.start,
    end: b.end,
    startLabel: b.startLabel,
    endLabel: b.endLabel,
    month: targetMonth,
    year: params.year ?? b.year,
    label: `Month ${targetMonth}`,
  };
}
