import { useEffect, useMemo, useState } from "react";
import {
  Activity, BatteryFull, DoorClosed, Flame, Home, Lightbulb, Lock, LockOpen, Minus, Plug, Plus, ShieldCheck,
  Signal, Thermometer, TriangleAlert, Wifi,
} from "lucide-react";

/**
 * Інтерактивне демо для гостей сайту (без реєстрації).
 * Увесь стан живе в браузері: це імітація інтерфейсу, без звернень до бекенду.
 */
const INITIAL = [
  { id: 1, name: "Люстра", room: "Вітальня", kind: "light", on: true, value: 80, power: 12 },
  { id: 2, name: "Термостат", room: "Вітальня", kind: "thermo", on: true, value: 21.5, power: 1500 },
  { id: 3, name: "Датчик руху", room: "Вітальня", kind: "motion", power: 0.5 },
  { id: 4, name: "Світло", room: "Кухня", kind: "light", on: false, value: 100, power: 12 },
  { id: 5, name: "Бойлер", room: "Кухня", kind: "plug", on: false, power: 2000 },
  { id: 6, name: "Датчик диму", room: "Кухня", kind: "smoke", power: 0.5 },
  { id: 7, name: "Нічник", room: "Спальня", kind: "light", on: false, value: 40, power: 12 },
  { id: 8, name: "Вхідний замок", room: "Передпокій", kind: "lock", on: true, power: 3 },
];
const ROOMS = ["Усі", "Вітальня", "Кухня", "Спальня", "Передпокій"];
const MODES = [
  { value: "Вдома", icon: Home, active: "bg-emerald-500 text-white" },
  { value: "Немає вдома", icon: DoorClosed, active: "bg-amber-500 text-white" },
  { value: "Охорона", icon: ShieldCheck, active: "bg-rose-500 text-white" },
];
const ICONS = { light: Lightbulb, thermo: Thermometer, plug: Plug, motion: Activity, smoke: Flame };
const ACCENT = {
  light: "bg-amber-100 text-amber-600", thermo: "bg-orange-100 text-orange-600", plug: "bg-sky-100 text-sky-600",
  lock: "bg-brand-100 text-brand-700", motion: "bg-emerald-100 text-emerald-600", smoke: "bg-emerald-100 text-emerald-600",
};

// Миттєва потужність пристрою (та сама логіка, що й у бекенді: calc_power)
function powerOf(d) {
  if (d.kind === "light") return d.on ? (d.power * d.value) / 100 : 0;
  if (d.kind === "thermo") return d.on ? d.power * 0.5 : 0;
  if (d.kind === "plug") return d.on ? d.power : 0;
  return d.power; // замок і датчики — режим очікування
}

export default function DemoPhone() {
  const [devices, setDevices] = useState(INITIAL);
  const [mode, setMode] = useState("Вдома");
  const [room, setRoom] = useState("Усі");
  const [alert, setAlert] = useState(null);
  const [note, setNote] = useState("");
  const [history, setHistory] = useState(() => Array.from({ length: 16 }, (_, i) => 500 + Math.sin(i / 2) * 180 + i * 8));

  const total = useMemo(() => devices.reduce((s, d) => s + powerOf(d), 0), [devices]);

  // Кожні 1,5 с додаємо точку на міні-графік — як телеметрія з симулятора
  useEffect(() => {
    const t = setInterval(() => {
      setHistory((h) => [...h.slice(1), Math.max(0, total * (0.92 + Math.random() * 0.16))]);
    }, 1500);
    return () => clearInterval(t);
  }, [total]);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(""), 2500);
    return () => clearTimeout(t);
  }, [note]);

  const update = (id, patch) => setDevices((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  // Датчик: плитка стає червоною («Спрацював!»). Тривога тримається до «Скинути»,
  // а рух у режимі «Вдома» — лише коротка подія без тривоги (датчик сам повертається в норму)
  const tap = (d) => {
    if (d.kind === "smoke" || (d.kind === "motion" && mode !== "Вдома")) {
      update(d.id, { triggered: true });
      setAlert(d.kind === "smoke" ? `Спрацював «${d.name}» (${d.room})` : `Рух у вітальні в режимі «${mode}»`);
      return;
    }
    if (d.kind === "motion") {
      update(d.id, { triggered: true });
      setTimeout(() => update(d.id, { triggered: false }), 2500);
      setNote("Рух у вітальні — режим «Вдома», без тривоги");
      return;
    }
    update(d.id, { on: !d.on });
  };

  const resetAlarm = () => {
    setAlert(null);
    setDevices((list) => list.map((d) => ({ ...d, triggered: false })));
  };

  const visible = devices.filter((d) => room === "Усі" || d.room === room);
  const insideTemp = devices.find((d) => d.kind === "thermo");
  const maxH = Math.max(...history, 1);

  return (
    <div className="relative mx-auto w-[320px] select-none">
      {/* Корпус телефона */}
      <div className="rounded-[2.75rem] border-[10px] border-zinc-900 bg-zinc-900 shadow-2xl shadow-brand-900/30">
        <div className="relative h-[620px] overflow-hidden rounded-[2.1rem] bg-slate-50">
          {/* Рядок стану */}
          <div className="flex items-center justify-between px-6 pb-1 pt-3 text-[11px] font-semibold text-slate-800">
            <span>9:41</span>
            <span className="absolute left-1/2 top-2 h-5 w-20 -translate-x-1/2 rounded-full bg-zinc-900" />
            <span className="flex items-center gap-1"><Signal className="h-3 w-3" /><Wifi className="h-3 w-3" /><BatteryFull className="h-3.5 w-3.5" /></span>
          </div>

          <div className="h-[590px] overflow-y-auto px-4 pb-6 pt-2 [scrollbar-width:none]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-bold text-slate-900">Привіт! 👋</p>
                <p className="text-xs text-slate-500">Квартира · Львів</p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">АБ</span>
            </div>

            {/* Стан будинку або тривога */}
            {alert ? (
              <div className="mt-3 animate-slide-in rounded-2xl bg-rose-500 p-3 text-white">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white/20 p-1.5 animate-pulse-ring"><TriangleAlert className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Тривога!</p>
                    <p className="truncate text-xs text-white/90">{alert}</p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-white/80">
                  Сповіщення надіслано{mode === "Охорона" ? " · сигнал передано охоронній компанії" : ""}
                </p>
                <button onClick={resetAlarm} className="mt-2 w-full rounded-xl bg-white/20 py-1.5 text-xs font-semibold hover:bg-white/30">
                  Скинути тривогу
                </button>
              </div>
            ) : (
              <div className="mt-3 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 p-3 text-white">
                <p className="flex items-center gap-1.5 text-xs text-white/85"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />Дім у безпеці</p>
                <div className="mt-1 flex items-end justify-between">
                  <p className="text-3xl font-bold">{insideTemp.value.toFixed(1)}°</p>
                  <div className="text-right text-[11px] text-white/85">
                    <p>Зараз споживається</p>
                    <p className="text-sm font-semibold text-white">{total >= 1000 ? `${(total / 1000).toFixed(2)} кВт` : `${Math.round(total)} Вт`}</p>
                  </div>
                </div>
                <div className="mt-2 flex h-8 items-end gap-0.5">
                  {history.map((h, i) => (
                    <div key={i} className="flex-1 rounded-sm bg-white/40 transition-all duration-500" style={{ height: `${Math.max(6, (h / maxH) * 100)}%` }} />
                  ))}
                </div>
              </div>
            )}

            {/* Режими */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1">
              {MODES.map(({ value, icon: Icon, active }) => (
                <button key={value} onClick={() => { setMode(value); setNote(`Режим «${value}»`); }}
                  className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition ${mode === value ? active : "text-slate-600"}`}>
                  <Icon className="h-3.5 w-3.5" />{value}
                </button>
              ))}
            </div>

            {/* Кімнати */}
            <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
              {ROOMS.map((r) => (
                <button key={r} onClick={() => setRoom(r)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${room === r ? "bg-slate-900 text-slate-50" : "bg-surface text-slate-600 ring-1 ring-slate-200"}`}>
                  {r}
                </button>
              ))}
            </div>

            {/* Плитки пристроїв */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {visible.map((d) => {
                const isSensor = d.kind === "motion" || d.kind === "smoke";
                const active = isSensor ? true : d.kind === "lock" ? true : d.on;
                const Icon = d.kind === "lock" ? (d.on ? Lock : LockOpen) : ICONS[d.kind];
                const status = d.kind === "lock" ? (d.on ? "Замкнено" : "Відімкнено")
                  : isSensor ? (d.triggered ? "Спрацював!" : "Норма · натисніть")
                  : d.kind === "light" ? (d.on ? `Увімк. · ${d.value}%` : "Вимкнено")
                  : d.kind === "thermo" ? (d.on ? `Нагрів до ${d.value.toFixed(1)}°` : "Вимкнено")
                  : d.on ? "Увімкнено" : "Вимкнено";
                return (
                  <div key={d.id}
                    className={`rounded-2xl p-2.5 text-left transition duration-300 ${d.triggered ? "bg-rose-50 ring-2 ring-rose-400 dark:bg-rose-500/15"
                      : active && !isSensor ? "bg-surface shadow-md ring-1 ring-slate-200" : "bg-slate-200/60"}`}>
                    <button onClick={() => (d.kind === "lock" ? update(d.id, { on: !d.on }) : tap(d))} className="w-full text-left">
                      <span className={`inline-flex rounded-full p-1.5 transition duration-300 ${d.triggered ? "bg-rose-500 text-white animate-pulse-ring"
                        : active && !isSensor ? ACCENT[d.kind] : isSensor ? ACCENT[d.kind] : "bg-slate-300/60 text-slate-500"}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <p className="mt-1.5 truncate text-xs font-semibold text-slate-900">{d.name}</p>
                      <p className={`truncate text-[10px] ${d.triggered ? "font-semibold text-rose-600" : "text-slate-500"}`}>{status}</p>
                    </button>
                    {d.kind === "light" && d.on && (
                      <input type="range" min="10" max="100" step="10" value={d.value} aria-label="Яскравість"
                        onChange={(e) => update(d.id, { value: Number(e.target.value) })} className="mt-1 h-1 w-full" />
                    )}
                    {d.kind === "thermo" && d.on && (
                      <div className="mt-1 flex items-center justify-between">
                        <button onClick={() => update(d.id, { value: Math.max(16, d.value - 0.5) })} className="rounded-lg bg-slate-100 p-1 text-slate-600" aria-label="Менше"><Minus className="h-3 w-3" /></button>
                        <button onClick={() => update(d.id, { value: Math.min(28, d.value + 0.5) })} className="rounded-lg bg-slate-100 p-1 text-slate-600" aria-label="Більше"><Plus className="h-3 w-3" /></button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Коротке повідомлення-підказка */}
          {note && (
            <div className="absolute inset-x-4 bottom-4 animate-slide-in rounded-xl bg-slate-900 px-3 py-2 text-center text-xs text-slate-50 shadow-lg">
              {note}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
