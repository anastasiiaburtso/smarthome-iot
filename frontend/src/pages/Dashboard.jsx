import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, BarChart3, Boxes, Clock, Lightbulb, LightbulbOff, Lock, LogOut, Play, Plus, Radar, ShieldAlert,
  ShieldCheck, Thermometer, TrendingDown, TrendingUp, Zap, Droplets,
} from "lucide-react";
import DeviceTile from "../components/DeviceTile.jsx";
import HousePlan from "../components/HousePlan.jsx";
import ModeSwitch from "../components/ModeSwitch.jsx";
import ScenarioIcon from "../components/ScenarioIcon.jsx";
import WeatherCard from "../components/WeatherCard.jsx";
import { useToast } from "../components/Toast.jsx";
import { Button, Card, EmptyState, ErrorBox, PageLoader } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { fmtMoney, fmtNum, fmtPower, fmtShortDate, fmtTime, isOn } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";
import { triggerText } from "../lib/scenarios.js";

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Доброї ночі";
  if (h < 12) return "Доброго ранку";
  if (h < 18) return "Доброго дня";
  return "Доброго вечора";
}

// Кличний відмінок для привітання: Ірина → Ірино, Оля → Олю, Наталія → Наталіє
function vocative(name = "") {
  if (name.endsWith("ія")) return `${name.slice(0, -1)}є`;
  if (name.endsWith("я")) return `${name.slice(0, -1)}ю`;
  if (name.endsWith("а")) return `${name.slice(0, -1)}о`;
  return name;
}

const EVENT_DOT = { "інцидент": "bg-rose-500", "команда": "bg-brand-500", "зміна доступу": "bg-amber-500", "виконання сценарію": "bg-emerald-500" };

// Головна сторінка будинку: стан, швидке керування, кімнати, плитки пристроїв, енергія, події
export default function Dashboard() {
  const { user } = useAuth();
  const { home, updateHome } = useHome();
  const toast = useToast();
  const [devices, setDevices] = useState(null);
  const [energy, setEnergy] = useState(null);
  const [events, setEvents] = useState([]);
  const [room, setRoom] = useState(null);
  const [error, setError] = useState("");
  const [bulk, setBulk] = useState("");
  const [scenarios, setScenarios] = useState([]);
  const [roomList, setRoomList] = useState(null);

  const isOwner = user.role === ROLES.OWNER;
  const analytics = user.role !== ROLES.GUEST;

  const load = useCallback(async () => {
    try {
      const [list, roomsData] = await Promise.all([
        api(`/api/homes/${home.home_id}/devices`),
        api(`/api/homes/${home.home_id}/rooms`).catch(() => null),
      ]);
      setDevices(list);
      setRoomList(roomsData);
      if (analytics) {
        const [en, ev] = await Promise.all([
          api(`/api/homes/${home.home_id}/energy?days=7`),
          api(`/api/homes/${home.home_id}/events?limit=8`),
        ]);
        setEnergy(en);
        setEvents(ev);
        api(`/api/homes/${home.home_id}/scenarios`).then(setScenarios).catch(() => setScenarios([]));
      }
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id, analytics]);

  useEffect(() => {
    setDevices(null);
    setRoom(null);
    load();
    const timer = setInterval(load, 30000); // автооновлення стану раз на 30 с
    window.addEventListener("devices:changed", load); // напр., тривогу скинули в банері
    return () => { clearInterval(timer); window.removeEventListener("devices:changed", load); };
  }, [load]);

  const replaceDevice = (d) => {
    setDevices((list) => list.map((x) => (x.device_id === d.device_id ? { ...x, ...d } : x)));
    if (analytics) api(`/api/homes/${home.home_id}/events?limit=8`).then(setEvents).catch(() => {});
  };

  // Кімнати з поверхами для плану будинку. Власник бачить усі кімнати (навіть порожні),
  // член сім'ї та гість — лише ті, де є доступні їм пристрої
  const rooms = useMemo(() => {
    const list = devices || [];
    const source = roomList || [...new Map(list.map((d) => [d.room_id, { room_id: d.room_id, name: d.room_name, floor: d.room_floor ?? 1 }])).values()];
    return source
      .map((r) => ({ id: r.room_id, name: r.name, floor: r.floor ?? 1, list: list.filter((d) => d.room_id === r.room_id) }))
      .filter((r) => isOwner || r.list.length > 0)
      .sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name, "uk"));
  }, [devices, roomList, isOwner]);

  // Групова дія над кількома пристроями (швидке керування)
  const runBulk = async (key, targets, action, extra) => {
    setBulk(key);
    let ok = 0;
    for (const d of targets) {
      try {
        await api(`/api/devices/${d.device_id}/command`, { method: "POST", body: { action } });
        ok += 1;
      } catch { /* пристрій без права керування — пропускаємо */ }
    }
    if (extra) await extra();
    await load();
    setBulk("");
    toast({ type: "success", title: "Готово", text: `Виконано для ${ok} з ${targets.length} пристроїв` });
  };

  const runScenario = async (sc) => {
    setBulk(`sc-${sc.scenario_id}`);
    try {
      const r = await api(`/api/scenarios/${sc.scenario_id}/run`, { method: "POST" });
      toast({ type: r.failed ? "error" : "success", title: `«${sc.name}»`, text: `Виконано ${r.executed}${r.scheduled ? `, відкладено ${r.scheduled}` : ""}${r.failed ? `, помилок ${r.failed}` : ""}` });
      await load();
    } catch (e) {
      toast({ type: "error", title: "Не вдалося запустити", text: e.message });
    } finally {
      setBulk("");
    }
  };

  if (!devices && !error) return <PageLoader />;
  const all = devices || [];
  const controllable = all.filter((d) => d.actions.length > 0);
  const lights = controllable.filter((d) => d.type_name === "освітлення");
  const lightsOn = lights.filter(isOn);
  const locks = controllable.filter((d) => d.actions.includes("замкнути"));
  const unlocked = locks.filter((d) => d.state !== "замкнено");
  const alarms = all.filter((d) => d.state === "спрацював");
  const thermos = all.filter((d) => d.type_name === "термостат" && d.value !== null);
  const insideTemp = thermos.length ? thermos.reduce((s, d) => s + d.value, 0) / thermos.length : null;
  const totalPower = all.reduce((s, d) => s + (d.power_w || 0), 0);
  const climate = all.filter((d) => d.type_name === "датчик клімату" && d.value !== null);
  const humidity = climate.length ? climate.reduce((s, d) => s + d.value, 0) / climate.length : null;
  const today = energy?.by_day?.[energy.by_day.length - 1];
  const maxDay = Math.max(...(energy?.by_day || []).map((d) => d.kwh), 0.001);
  const shown = (room ? all.filter((d) => d.room_id === room) : all)
    .slice().sort((a, b) => (a.category === "датчик") - (b.category === "датчик") || a.room_name.localeCompare(b.room_name, "uk"));

  const leaveHome = () => runBulk(
    "leave",
    controllable.filter((d) => isOn(d) && d.type_name !== "камера" && d.type_name !== "термостат"),
    "вимкнути",
    async () => {
      if (home.mode === "Вдома" && isOwner) { // режим «Немає вдома» вмикає лише власник
        try {
          updateHome(await api(`/api/homes/${home.home_id}/mode`, { method: "PATCH", body: { mode: "Немає вдома" } }));
          window.dispatchEvent(new Event("devices:changed"));
        } catch (e) { toast({ type: "error", title: "Режим не змінено", text: e.message }); }
      }
    },
  );

  const QUICK = [
    {
      key: "lights", icon: lightsOn.length ? Lightbulb : LightbulbOff, title: "Світло",
      text: lights.length ? `${lightsOn.length} з ${lights.length} увімкнено` : "Немає пристроїв",
      action: lightsOn.length ? "Вимкнути все" : "Увімкнути все",
      disabled: lights.length === 0,
      run: () => runBulk("lights", lightsOn.length ? lightsOn : lights, lightsOn.length ? "вимкнути" : "увімкнути"),
    },
    {
      key: "locks", icon: Lock, title: "Замки",
      text: locks.length ? (unlocked.length ? `${unlocked.length} відімкнено` : "Усі замкнено") : "Немає замків",
      action: "Замкнути все", disabled: unlocked.length === 0,
      run: () => runBulk("locks", unlocked, "замкнути"),
    },
    {
      key: "leave", icon: LogOut, title: "Я йду з дому",
      text: isOwner ? "Вимкнути світло й розетки, режим «Немає вдома», замкнути двері" : "Вимкнути світло й розетки", action: "Запустити",
      disabled: user.role === ROLES.GUEST, run: leaveHome,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Привітання і режим */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">
            {new Date().toLocaleDateString("uk-UA", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{greeting()}, {vocative(user.first_name)}! 👋</h1>
          <p className="mt-1 text-slate-500">{home.name} · {home.address}</p>
        </div>
        <ModeSwitch />
      </div>

      <ErrorBox message={error} />

      {/* ---------- Ряд 1: стан будинку + план (ліворуч), погода, керування, енергія (праворуч) ---------- */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-12">
        <section className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-surface xl:col-span-8">
          {/* Стан будинку */}
          <div className={`relative overflow-hidden px-6 pb-6 pt-5 text-white ${alarms.length ? "bg-gradient-to-br from-rose-600 to-rose-500" : "bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 dark:from-[#2e1065] dark:via-[#4c1d95] dark:to-[#6d28d9]"}`}>
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div className="relative flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/90">
              <span className="flex items-center gap-2 font-medium">
                {alarms.length ? <ShieldAlert className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                {alarms.length ? `Увага: спрацювало датчиків — ${alarms.length}` : "Дім у безпеці"}
              </span>
              <span className="ml-auto rounded-full bg-white/15 px-2.5 py-0.5 text-xs">
                Режим «{home.mode}» з {new Date(home.mode_changed_at).toLocaleString("uk-UA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
            <div className="relative mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-5">
              <StatusValue icon={Thermometer} label="Всередині" value={insideTemp !== null ? `${fmtNum(insideTemp)}°` : "—"} />
              <StatusValue icon={Droplets} label="Вологість" value={humidity !== null ? `${Math.round(humidity)}%` : "—"} />
              <StatusValue icon={Zap} label="Потужність" value={fmtPower(totalPower)} />
              <StatusValue icon={Boxes} label="Увімкнено" value={<>{all.filter(isOn).length}<span className="text-base font-medium text-white/70">/{all.length}</span></>} />
              {today && <StatusValue icon={BarChart3} label="Сьогодні" value={<>{fmtNum(today.kwh, 1)}<span className="text-base font-medium text-white/70"> кВт·год</span></>} />}
            </div>
            {alarms.length > 0 && (
              <p className="relative mt-4 rounded-xl bg-white/15 px-3 py-2 text-sm">
                {alarms.map((d) => `${d.name} (${d.room_name})`).join(", ")}
              </p>
            )}
          </div>

          {/* План будинку — продовження тієї самої картки */}
          {rooms.length > 0 ? (
            <div className="flex flex-1 flex-col">
              <HousePlan embedded rooms={rooms} selected={room} onSelect={setRoom} title={home.name}
                footer={isOwner && (
                  <div className="border-t border-slate-100 px-5 py-3 text-right">
                    <Link to="/app/rooms" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">Керувати кімнатами <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </div>
                )} />
            </div>
          ) : (
            <EmptyState icon={Boxes} title="Кімнат ще немає" text="Додайте кімнати, щоб побачити план будинку."
              action={isOwner && <Link to="/app/rooms"><Button><Plus className="h-4 w-4" />Додати кімнату</Button></Link>} />
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5 xl:col-span-4">
          <WeatherCard address={home.address} devices={all} insideTemp={insideTemp} busy={bulk === "weather"}
            onAdvice={(a) => runBulk("weather", a.devices, a.action)} />

          {/* Швидке керування */}
          <Card className="p-5">
            <h2 className="font-semibold text-slate-900">Швидке керування</h2>
            <div className="mt-3 space-y-2">
              {QUICK.map(({ key, icon: Icon, title, text, action, disabled, run }) => (
                <div key={key} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="rounded-xl bg-brand-50 p-2 text-brand-700"><Icon className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{title}</p>
                    <p className="truncate text-xs text-slate-500">{text}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={run} disabled={disabled || !!bulk} loading={bulk === key}>{action}</Button>
                </div>
              ))}
            </div>
          </Card>

          {/* Енергія за тиждень — розтягується до низу ряду, щоб не було порожнечі */}
          {analytics && (
            <Card className="flex flex-1 flex-col p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold text-slate-900"><BarChart3 className="h-4 w-4 text-brand-600" />Енергоспоживання</h2>
                <Link to="/app/energy" className="text-sm text-brand-700 hover:underline">Детально</Link>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{fmtNum(today?.kwh, 1)} <span className="text-base font-medium text-slate-500">кВт·год сьогодні</span></p>
              <p className="text-sm text-slate-500">{today ? fmtMoney(today.cost_uah) : ""} · за 7 днів {fmtNum(energy?.total_kwh, 1)} кВт·год</p>
              {energy && (
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {energy.change_pct !== null && (
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${energy.change_pct > 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
                      {energy.change_pct > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                      {energy.change_pct > 0 ? "+" : ""}{fmtNum(energy.change_pct)}% за добу до попер. тижня
                    </span>
                  )}
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">прогноз на місяць ≈ {fmtMoney(energy.forecast_month_cost_uah)}</span>
                </div>
              )}
              <div className="mt-4 flex min-h-[7rem] flex-1 gap-1.5">
                {(energy?.by_day || []).map((d, i, arr) => (
                  <div key={d.date} className="group flex h-full flex-1 flex-col items-center gap-1">
                    <div className="flex w-full flex-1 items-end">
                      <div title={`${fmtNum(d.kwh, 2)} кВт·год`}
                        className={`w-full rounded-lg transition ${i === arr.length - 1 ? "bg-brand-600" : "bg-brand-200 group-hover:bg-brand-300"}`}
                        style={{ height: `${Math.max(6, (d.kwh / maxDay) * 100)}%` }} />
                    </div>
                    <span className="text-[10px] text-slate-400">{fmtShortDate(d.date).slice(0, 2)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* ---------- Ряд 2: пристрої (ліворуч), сценарії й останні події (праворуч) ---------- */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-12">
        <section className={`min-w-0 ${analytics ? "xl:col-span-8" : "xl:col-span-12"}`}>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">
            {room ? rooms.find((r) => r.id === room)?.name : "Усі пристрої"}
            <span className="ml-2 text-sm font-normal text-slate-400">{shown.length}</span>
          </h2>
          {all.length === 0 ? (
            <Card>
              <EmptyState icon={Boxes} title="Ще немає пристроїв"
                text={isOwner ? "Додайте перший пристрій, щоб керувати ним звідси." : "Власник ще не надав вам доступу до пристроїв."}
                action={isOwner && <Link to="/app/devices"><Button><Plus className="h-4 w-4" />Додати пристрій</Button></Link>} />
            </Card>
          ) : (
            <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${analytics ? "" : "2xl:grid-cols-4"}`}>
              {shown.map((d) => <DeviceTile key={d.device_id} device={d} onChange={replaceDevice} canSimulate={isOwner} />)}
            </div>
          )}
        </section>

        {analytics && (
          <div className="flex min-w-0 flex-col gap-5 xl:col-span-4">
            {scenarios.length > 0 && (
              <section>
                <h2 className="mb-3 flex items-center justify-between text-lg font-semibold text-slate-900">
                  Сценарії
                  <Link to="/app/scenarios" className="flex items-center gap-1 text-sm font-normal text-brand-700 hover:underline">Усі <ArrowRight className="h-3.5 w-3.5" /></Link>
                </h2>
                <Card className="divide-y divide-slate-100 p-2">
                  {scenarios.slice(0, 4).map((sc) => (
                    <div key={sc.scenario_id} className="flex items-center gap-3 p-2.5">
                      <ScenarioIcon name={sc.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{sc.name}</p>
                        <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                          {sc.trigger_type === "розклад" ? <Clock className="h-3 w-3 shrink-0" /> : <Radar className="h-3 w-3 shrink-0" />}
                          <span className="truncate">{sc.status === "активний" ? triggerText(sc) : "лише вручну"}</span>
                        </p>
                      </div>
                      <button onClick={() => runScenario(sc)} disabled={!!bulk} aria-label={`Запустити «${sc.name}»`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition hover:bg-brand-700 disabled:opacity-50">
                        {bulk === `sc-${sc.scenario_id}` ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Play className="h-4 w-4 translate-x-px" />}
                      </button>
                    </div>
                  ))}
                </Card>
              </section>
            )}

            <section className="flex flex-1 flex-col">
              <h2 className="mb-3 flex items-center justify-between text-lg font-semibold text-slate-900">
                Останні події
                <Link to="/app/events" className="text-sm font-normal text-brand-700 hover:underline">Усі</Link>
              </h2>
              <Card className="flex-1 p-5">
                {events.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">Подій ще немає</p>
                ) : (
                  <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                    {events.map((e) => (
                      <li key={e.event_id} className="relative">
                        <span className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-surface ${e.result === "помилка" ? "bg-rose-500" : EVENT_DOT[e.event_type] || "bg-slate-400"}`} />
                        <p className="text-xs text-slate-400">{fmtTime(e.occurred_at)} · {e.event_type}</p>
                        <p className="text-sm text-slate-700">{e.description}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

// Одне значення у фіолетовій картці: шрифт зменшується на вузьких екранах, текст не переноситься
function StatusValue({ icon: Icon, label, value }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 truncate text-xs text-white/75"><Icon className="h-3.5 w-3.5 shrink-0" />{label}</p>
      <p className="mt-1 whitespace-nowrap text-2xl font-bold tracking-tight sm:text-3xl 2xl:text-4xl">{value}</p>
    </div>
  );
}
