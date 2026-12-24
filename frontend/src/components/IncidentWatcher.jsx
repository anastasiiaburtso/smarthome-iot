import { useEffect, useRef } from "react";
import { api } from "../lib/api.js";
import { useHome } from "../lib/home.jsx";
import { useToast } from "./Toast.jsx";

// Кожні 15 с перевіряє нові інциденти в журналі й показує сповіщення (імітація push, FR-06–FR-08)
export default function IncidentWatcher() {
  const { home } = useHome();
  const homeId = home?.home_id; // лише будинок, підтверджений сервером
  const toast = useToast();
  const lastId = useRef(null);

  useEffect(() => {
    if (!homeId) return undefined;
    lastId.current = null;
    let stopped = false;

    const check = async () => {
      try {
        const events = await api(`/api/homes/${homeId}/events?event_type=інцидент&limit=10`);
        if (stopped) return;
        const maxId = events.reduce((m, e) => Math.max(m, e.event_id), 0);
        if (lastId.current !== null) {
          events
            .filter((e) => e.event_id > lastId.current && e.notification_status === "доставлено")
            .reverse()
            .forEach((e) => toast({ type: "alert", title: "Сповіщення безпеки", text: e.description }));
        }
        lastId.current = Math.max(lastId.current ?? 0, maxId);
      } catch {
        /* гість не має доступу до журналу — просто мовчимо */
      }
    };

    const onSeen = (e) => { lastId.current = Math.max(lastId.current ?? 0, e.detail); };
    window.addEventListener("incident:seen", onSeen);

    check();
    const timer = setInterval(check, 15000);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("incident:seen", onSeen);
    };
  }, [homeId, toast]);

  return null;
}
