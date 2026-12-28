import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "../lib/api.js";
import { fmtTime } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";
import { useToast } from "./Toast.jsx";

const POLL_MS = 10000;   // як часто перевіряємо стан датчиків
const ROTATE_MS = 3000;  // як часто змінюється тривога в банері

/**
 * Центр тривог (FR-06–FR-08):
 *  • банер на всіх сторінках з активними тривогами — датчики у стані «спрацював»;
 *    якщо тривог кілька, вони змінюють одна одну по колу кожні 3 с з ефектом мигання;
 *  • кнопка «Скинути» підтверджує тривогу (датчик повертається в «норма»);
 *  • спливаюче сповіщення про кожен новий інцидент у журналі.
 */
export default function AlarmCenter() {
  const { home } = useHome();
  const homeId = home?.home_id;
  const toast = useToast();
  const [alarms, setAlarms] = useState([]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const lastEventId = useRef(null);

  const load = useCallback(async () => {
    if (!homeId) return;
    try {
      const devices = await api(`/api/homes/${homeId}/devices`);
      setAlarms(devices.filter((d) => d.state === "спрацював"));
    } catch { /* немає доступу — мовчимо */ }
    try {
      const events = await api(`/api/homes/${homeId}/events?event_type=інцидент&limit=10`);
      const maxId = events.reduce((m, e) => Math.max(m, e.event_id), 0);
      if (lastEventId.current !== null) {
        events
          .filter((e) => e.event_id > lastEventId.current && e.notification_status === "доставлено")
          .reverse()
          .forEach((e) => toast({ type: "alert", title: "Сповіщення безпеки", text: e.description }));
      }
      lastEventId.current = Math.max(lastEventId.current ?? 0, maxId);
    } catch { /* гість не має доступу до журналу */ }
  }, [homeId, toast]);

  useEffect(() => {
    lastEventId.current = null;
    setAlarms([]);
    load();
    const timer = setInterval(load, POLL_MS);
    // Інші частини інтерфейсу повідомляють про зміни (симуляція події, скидання тривоги)
    const onChanged = () => load();
    const onSeen = (e) => { lastEventId.current = Math.max(lastEventId.current ?? 0, e.detail); load(); };
    window.addEventListener("devices:changed", onChanged);
    window.addEventListener("incident:seen", onSeen);
    return () => {
      clearInterval(timer);
      window.removeEventListener("devices:changed", onChanged);
      window.removeEventListener("incident:seen", onSeen);
    };
  }, [load]);

  // Перемикання тривог по колу
  useEffect(() => {
    if (alarms.length < 2) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % alarms.length), ROTATE_MS);
    return () => clearInterval(t);
  }, [alarms.length]);

  useEffect(() => { if (index >= alarms.length) setIndex(0); }, [alarms.length, index]);

  if (alarms.length === 0) return null;
  const alarm = alarms[Math.min(index, alarms.length - 1)];

  const acknowledge = async () => {
    setBusy(true);
    try {
      await api(`/api/devices/${alarm.device_id}/acknowledge`, { method: "POST" });
      toast({ type: "success", title: "Тривогу скинуто", text: `${alarm.name} (${alarm.room_name})` });
      window.dispatchEvent(new Event("devices:changed"));
    } catch (e) {
      toast({ type: "error", title: "Не вдалося скинути", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sticky top-[57px] z-20 border-b border-rose-700 bg-rose-600 text-white shadow-lg">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:px-6">
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 animate-pulse-ring">
          <BellRing className="h-5 w-5" />
        </span>
        {/* key змінюється → блок перемальовується з анімацією «мигання» */}
        <div key={`${alarm.device_id}-${index}`} className="min-w-0 flex-1 animate-alarm-blink">
          <p className="truncate text-sm font-semibold">
            Тривога{alarms.length > 1 ? ` ${index + 1} з ${alarms.length}` : ""}: {alarm.name}
          </p>
          <p className="truncate text-xs text-white/85">
            {alarm.room_name} · {alarm.type_name} · спрацював о {fmtTime(alarm.last_seen)}
          </p>
        </div>
        {alarms.length > 1 && (
          <div className="hidden items-center gap-1 sm:flex">
            <button onClick={() => setIndex((index - 1 + alarms.length) % alarms.length)} className="rounded-lg p-1.5 hover:bg-white/15" aria-label="Попередня тривога"><ChevronLeft className="h-4 w-4" /></button>
            <div className="flex gap-1">
              {alarms.map((a, i) => <span key={a.device_id} className={`h-1.5 w-1.5 rounded-full ${i === index ? "bg-white" : "bg-white/40"}`} />)}
            </div>
            <button onClick={() => setIndex((index + 1) % alarms.length)} className="rounded-lg p-1.5 hover:bg-white/15" aria-label="Наступна тривога"><ChevronRight className="h-4 w-4" /></button>
          </div>
        )}
        <button onClick={acknowledge} disabled={busy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-sm font-semibold text-rose-700 transition hover:bg-white/90 disabled:opacity-60">
          <Check className="h-4 w-4" />Скинути
        </button>
      </div>
    </div>
  );
}
