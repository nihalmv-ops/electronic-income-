import type { LucideIcon } from 'lucide-react';

export type StatCardTone = 'navy' | 'yellow' | 'emerald' | 'rose' | 'amber' | 'slate';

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
    iconBg: 'bg-yellow-400/10 border border-yellow-400/25',
    iconText: 'text-yellow-400',
    valueText: 'text-white',
  },
  yellow: {
    iconBg: 'bg-yellow-400/10 border border-yellow-400/25',
    iconText: 'text-yellow-400',
    valueText: 'text-yellow-400',
  },
  emerald: {
    iconBg: 'bg-emerald-500/10 border border-emerald-500/25',
    iconText: 'text-emerald-400',
    valueText: 'text-emerald-400',
  },
  rose: {
    iconBg: 'bg-rose-500/10 border border-rose-500/25',
    iconText: 'text-rose-400',
    valueText: 'text-rose-400',
  },
  amber: {
    iconBg: 'bg-amber-500/10 border border-amber-500/25',
    iconText: 'text-amber-300',
    valueText: 'text-amber-300',
  },
  slate: {
    iconBg: 'bg-zinc-800 border border-zinc-700',
    iconText: 'text-zinc-300',
    valueText: 'text-white',
  },
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'yellow',
  loading = false,
}: StatCardProps) {
  const styles = TONE_STYLES[tone];

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
        <div className="flex items-start justify-between">
          <div className="h-4 w-28 animate-pulse rounded bg-zinc-800" />
          <div className="h-9 w-9 animate-pulse rounded-lg bg-zinc-800" />
        </div>
        <div className="mt-4 h-7 w-32 animate-pulse rounded bg-zinc-800" />
        <div className="mt-2 h-3 w-24 animate-pulse rounded bg-zinc-800/70" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card transition hover:border-yellow-400/40">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{title}</p>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${styles.iconBg}`}>
          <Icon className={`h-4 w-4 ${styles.iconText}`} />
        </div>
      </div>
      <p className={`mt-3 text-2xl font-bold tracking-tight ${styles.valueText}`}>{value}</p>
      {subtitle && <p className="mt-1.5 text-xs text-zinc-400">{subtitle}</p>}
    </div>
  );
}
