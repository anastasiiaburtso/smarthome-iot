import { createContext, useCallback, useContext, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

// Спливаючі сповіщення (замість push-сповіщень із ЛР-1 — у межах вебзастосунку)
const ToastContext = createContext(null);

const STYLES = {
  success: { icon: CheckCircle2, box: "border-emerald-200", iconCls: "text-emerald-600" },
  error: { icon: AlertTriangle, box: "border-rose-200", iconCls: "text-rose-600" },
  alert: { icon: AlertTriangle, box: "border-rose-300 bg-rose-50", iconCls: "text-rose-600" },
  info: { icon: Info, box: "border-sky-200", iconCls: "text-sky-600" },
};

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback((toast) => {
    const id = nextId++;
    setToasts((list) => [...list.slice(-3), { id, type: "info", ...toast }]);
    setTimeout(() => dismiss(id), toast.duration || (toast.type === "alert" ? 10000 : 4000));
  }, [dismiss]);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => {
          const s = STYLES[t.type] || STYLES.info;
          const Icon = s.icon;
          return (
            <div key={t.id} className={`pointer-events-auto flex animate-slide-in items-start gap-3 rounded-xl border bg-surface p-3 shadow-lg ${s.box}`}>
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${s.iconCls}`} />
              <div className="min-w-0 flex-1">
                {t.title && <p className="text-sm font-semibold text-slate-900">{t.title}</p>}
                {t.text && <p className="text-sm text-slate-600">{t.text}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} className="text-slate-400 hover:text-slate-600" aria-label="Закрити">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
