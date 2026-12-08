import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, X } from 'lucide-react';
import { employeeService } from '../../services/employeeService';
import type { EmployeeWorkHistoryResponse } from '../../types/work.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../utils/formatters';

interface EmployeeWorkHistoryModalProps {
  employeeId: string | null;
  onClose: () => void;
}

export function EmployeeWorkHistoryModal({
  employeeId,
  onClose,
}: EmployeeWorkHistoryModalProps) {
  const [data, setData] = useState<EmployeeWorkHistoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!employeeId) {
      setData(null);
      return;
    }
    setIsLoading(true);
    void employeeService
      .getWorkHistory(employeeId)
      .then(setData)
      .finally(() => setIsLoading(false));
  }, [employeeId]);

  if (!employeeId) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Briefcase className="h-5 w-5 text-yellow-400" />
            <div>
              <h2 className="text-base font-bold text-white">Employee Work History</h2>
              {data?.employee && (
                <p className="text-xs text-zinc-400">
                  {data.employee.employeeCode} &bull; {data.employee.name} (
                  {formatEnumLabel(data.employee.role)})
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 animate-pulse rounded-lg bg-zinc-800" />
              ))}
            </div>
          ) : !data || data.works.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No repair jobs assigned to this employee yet.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800">
              {data.works.map((work) => (
                <div
                  key={work._id}
                  className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/works/${work._id}`}
                        onClick={onClose}
                        className="font-mono text-xs font-bold text-yellow-400 hover:underline"
                      >
                        {work.workNumber}
                      </Link>
                      <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                        {work.status === 'pending' ? 'New' : formatEnumLabel(work.status)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          work.isCurrentlyAssigned
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {work.isCurrentlyAssigned ? 'Currently Assigned' : 'Past Assignment'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-white">{work.title}</p>
                    <p className="text-xs text-zinc-400">
                      Customer: {work.customerId?.name ?? 'Unknown'} &bull; Registered:{' '}
                      {formatDate(work.registrationDate)}
                      {work.workingDays > 0 ? ` • ${work.workingDays} working day(s)` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">
                      {formatCurrency(work.totalAmount)}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {formatEnumLabel(work.paymentStatus)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
