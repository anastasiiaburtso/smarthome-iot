import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { api } from "../lib/api.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { formatLeft, untilText } from "../lib/duration.js";
import { useHome } from "../lib/home.jsx";

// Для гостя: скільки ще діє доступ. Коли термін вийшов або власник деактивував доступ — будинок зникає зі списку
export default function GuestBanner() {
  const { user } = useAuth();
  const { reload, homes } = useHome();
  const [left, setLeft] = useState(null);
  const isGuest = user?.role === ROLES.GUEST;

  useEffect(() => {
    if (!isGuest) return undefined;
    const check = async () => {
      try {
        const me = await api("/api/auth/me");
        setLeft(me.access_minutes_left ?? 0);
        if (!me.access_minutes_left) reload();
      } catch { /* ignore */ }
    };
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, [isGuest, reload]);

  if (!isGuest || left === null || left <= 0 || homes.length === 0) return null;
  return (
    <div className="border-b border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
      <p className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 text-sm sm:px-6">
        <Clock className="h-4 w-4 shrink-0" />
        <span>Гостьовий доступ · діє ще <b>{formatLeft(left)}</b> (до {untilText(left)})</span>
      </p>
    </div>
  );
}
