import { CheckCircle2, Clock, PackageCheck, Rocket, Wrench, XCircle } from 'lucide-react';
import type { OrderStatus } from '../types';
import { useApp } from '../context/AppContext';

export function StatusText({ status }: { status: OrderStatus }) {
  const { t } = useApp();
  const label = t.dashboard.statusLabels[status] || status;

  switch (status) {
    case 'verified':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#231F6B] dark:text-indigo-300">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {label}
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#231F6B] dark:text-[#FF8A4C]">
          <PackageCheck className="w-3.5 h-3.5" />
          {label}
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF8A4C]">
          <Wrench className="w-3.5 h-3.5" />
          {label}
        </span>
      );
    case 'live':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <Rocket className="w-3.5 h-3.5" />
          {label}
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
          <XCircle className="w-3.5 h-3.5" />
          {label}
        </span>
      );
    case 'pending':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <Clock className="w-3.5 h-3.5" />
          {label}
        </span>
      );
  }
}
