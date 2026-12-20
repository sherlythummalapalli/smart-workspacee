import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastNotice {
  id: number;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface ToastBarProps {
  notice: ToastNotice | null;
  onDismiss: () => void;
}

export function ToastBar({ notice, onDismiss }: ToastBarProps) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onDismiss, 4800);
    return () => window.clearTimeout(timer);
  }, [notice, onDismiss]);

  if (!notice) return null;

  const styles =
    notice.tone === 'success'
      ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
      : notice.tone === 'error'
      ? 'bg-red-950 text-red-50 border-red-800'
      : 'bg-slate-900 text-slate-50 border-slate-700';

  const Icon =
    notice.tone === 'success' ? CheckCircle2 : notice.tone === 'error' ? AlertCircle : Info;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 max-w-md w-[calc(100vw-2.5rem)] sm:w-auto"
      role="status"
      aria-live="polite"
    >
      <div className={`flex items-start gap-3 px-4 py-3 rounded-lg border shadow-lg ${styles}`}>
        <Icon className="w-4 h-4 mt-0.5 shrink-0" />
        <p className="text-sm leading-snug flex-1">{notice.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-0.5 opacity-75 hover:opacity-100 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
