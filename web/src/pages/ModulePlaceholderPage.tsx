import { Link } from 'react-router-dom';
import { ArrowLeft, Layers } from 'lucide-react';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
}

export function ModulePlaceholderPage({ title, description }: ModulePlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
        <Layers className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-navy-900">{title} Module</h2>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
      <p className="mt-4 inline-block rounded-full border border-navy-100 bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-800">
        Protected Route Ready &bull; Full CRUD Scheduled for Phase 3+
      </p>
      <div className="mt-6">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
