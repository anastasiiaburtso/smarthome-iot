import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Boxes, Gauge, Plus, Power, ShieldAlert, Zap } from "lucide-react";
import DeviceCard from "../components/DeviceCard.jsx";
import ModeSwitch from "../components/ModeSwitch.jsx";
import { Badge, Button, Card, EmptyState, ErrorBox, PageLoader, Stat } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { eventTone, fmtDateTime, fmtMoney, fmtNum, fmtPower, isOn } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";

// Головна сторінка будинку: режим, ключові показники, пристрої за кімнатами, останні події
export default function Dashboard() {
  const { user } = useAuth();
  const { home } = useHome();
  const [devices, setDevices] = useState(null);
  const [energy, setEnergy] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");

  const isOwner = user.role === ROLES.OWNER;
  const canSeeAnalytics = user.role !== ROLES.GUEST;
  const canChangeMode = user.role !== ROLES.GUEST;

  const load = useCallback(async () => {
    try {
      const list = await api(`/api/homes/${home.home_id}/devices`);
      setDevices(list);
      if (canSeeAnalytics) {
        const [en, ev] = await Promise.all([
          api(`/api/homes/${home.home_id}/energy?days=1`),
          api(`/api/homes/${home.home_id}/events?limit=6`),
        ]);
        setEnergy(en);
        setEvents(ev);
      }
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id, canSeeAnalytics]);

  useEffect(() => {
    setDevices(null);
    load();
    const timer = setInterval(load, 30000); // автооновлення стану раз на 30 с
    return () => clearInterval(timer);
  }, [load]);

  const replaceDevice = (d) => {
    setDevices((list) => list.map((x) => (x.device_id === d.device_id ? { ...x, ...d } : x)));
    if (canSeeAnalytics) api(`/api/homes/${home.home_id}/events?limit=6`).then(setEvents).catch(() => {});
  };

  // Групування пристроїв за кімнатами
  const byRoom = useMemo(() => {
    const groups = new Map();
    (devices || []).forEach((d) => {
      if (!groups.has(d.room_name)) groups.set(d.room_name, []);
      groups.get(d.room_name).push(d);
    });
    return [...groups.entries()];
  }, [devices]);

  if (!devices && !error) return <PageLoader />;

  const onCount = (devices || []).filter(isOn).length;
  const totalPower = (devices || []).reduce((s, d) => s + (d.power_w || 0), 0);
  const alarms = (devices || []).filter((d) => d.state === "спрацював").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{home.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{home.address} · режим з {fmtDateTime(home.mode_changed_at)}</p>
        </div>
        <ModeSwitch disabled={!canChangeMode} />
      </div>

      <ErrorBox message={error} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Boxes} label="Пристрої" value={devices?.length ?? 0} hint={`${(devices || []).filter((d) => d.is_online).length} онлайн`} />
        <Stat icon={Power} label="Увімкнено зараз" value={onCount} tone="blue" />
        <Stat icon={Gauge} label="Поточна потужність" value={fmtPower(totalPower)} tone="amber" />
        {canSeeAnalytics ? (
          <Stat icon={Zap} label="Спожито сьогодні" value={`${fmtNum(energy?.total_kwh, 2)} кВт·год`} hint={energy ? fmtMoney(energy.cost_uah) : ""} tone="violet" />
        ) : (
          <Stat icon={ShieldAlert} label="Тривоги" value={alarms} tone="red" />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {devices.length === 0 ? (
            <Card>
              <EmptyState icon={Boxes} title="Ще немає пристроїв"
                text={isOwner ? "Додайте перший пристрій, щоб керувати ним з дашборда." : "Власник ще не надав вам доступу до пристроїв."}
                action={isOwner && <Link to="/app/devices"><Button><Plus className="h-4 w-4" />Додати пристрій</Button></Link>} />
            </Card>
          ) : (
            byRoom.map(([room, list]) => (
              <section key={room}>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                  {room} <span className="font-normal normal-case text-slate-400">· {list.length}</span>
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                  {list.map((d) => <DeviceCard key={d.device_id} device={d} onChange={replaceDevice} canSimulate={isOwner} />)}
                </div>
              </section>
            ))
          )}
        </div>

        {canSeeAnalytics && (
          <Card className="h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="font-semibold text-slate-900">Останні події</h2>
              <Link to="/app/events" className="text-sm text-brand-700 hover:underline">Усі</Link>
            </div>
            {events.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">Подій ще немає</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {events.map((e) => (
                  <li key={e.event_id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={eventTone(e.event_type, e.result)}>{e.event_type}</Badge>
                      <span className="text-xs text-slate-400">{fmtDateTime(e.occurred_at)}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700">{e.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
