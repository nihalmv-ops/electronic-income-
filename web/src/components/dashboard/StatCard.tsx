import type { LucideIcon } from 'lucide-react';

export type StatCardTone = 'navy' | 'emerald' | 'rose' | 'amber' | 'slate';

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: StatCardTone;
  loading?: boolean;
}

const TONE_STYLES: Record<StatCardTone, { iconBg: string; iconText: string; valueText: string }> = {
  navy: {
    iconBg: 'bg-navy-50 border border-navy-100',
    iconText: 'text-navy-800',
    valueText: 'text-navy-900',
  },
  emerald: {
    iconBg: 'bg-emerald-50 border border-emerald-100',
    iconText: 'text-emerald-700',
    valueText: 'text-emerald-700',
  },
  rose: {
    iconBg: 'bg-rose-50 border border-rose-100',
    iconText: 'text-rose-700',
    valueText: 'text-rose-700',
  },
  amber: {
    iconBg: 'bg-amber-50 border border-amber-100',
    iconText: 'text-amber-700',
    valueText: 'text-navy-900',
  },
  slate: {
    iconBg: 'bg-slate-100 border border-slate-200',
    iconText: 'text-slate-700',
    valueText: 'text-navy-900',
  },
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'navy',
  loading = false,
}: StatCardProps) {
  const styles = TONE_STYLES[tone];

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-start justify-between">
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
          <div className="h-9 w-9 animate-pulse rounded-lg bg-slate-200" />
        </div>
        <div className="mt-4 h-7 w-32 animate-pulse rounded bg-slate-200" />
        <div className="mt-2 h-3 w-24 animate-pulse rounded bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-navy-200">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${styles.iconBg}`}>
          <Icon className={`h-4 w-4 ${styles.iconText}`} />
        </div>
      </div>
      <p className={`mt-3 text-2xl font-bold tracking-tight ${styles.valueText}`}>{value}</p>
      {subtitle && <p className="mt-1.5 text-xs text-slate-500">{subtitle}</p>}
    </div>
  );
}
