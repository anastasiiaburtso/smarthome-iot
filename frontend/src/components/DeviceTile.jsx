import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Minus, Plus, Zap } from "lucide-react";
import { api } from "../lib/api.js";
import { deviceIcon, fmtNum, fmtPower, isOn } from "../lib/format.js";
import { useToast } from "./Toast.jsx";

// Колір іконки увімкненого пристрою залежно від типу
const ACCENT = {
  "освітлення": "bg-amber-100 text-amber-600",
  "термостат": "bg-orange-100 text-orange-600",
  "розумна розетка": "bg-sky-100 text-sky-600",
  "камера": "bg-brand-100 text-brand-700",
  "замок": "bg-brand-100 text-brand-700",
};

function statusText(d) {
  if (d.type_name === "датчик клімату") return d.value !== null ? `Вологість ${Math.round(d.value)}%` : "Норма";
  if (d.category === "датчик") return d.state === "спрацював" ? "Спрацював!" : "Норма";
  if (d.state === "замкнено") return "Замкнено";
  if (d.state === "відімкнено") return "Відімкнено";
  if (!isOn(d)) return "Вимкнено";
  if (d.value_unit === "%") return `Увімкнено · ${fmtNum(d.value, 0)}%`;
  if (d.value_unit === "°C") return `Нагрів до ${fmtNum(d.value)}°`;
  return "Увімкнено";
}

/**
 * Плитка пристрою (як в Apple Home): натискання на плитку виконує головну дію —
 * увімкнути/вимкнути або замкнути/відімкнути. Активна плитка «світиться».
 */
export default function DeviceTile({ device, onChange, canSimulate }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(device.value ?? 0);
  useEffect(() => { setValue(device.value ?? 0); }, [device.value]);

  const Icon = deviceIcon(device.type_name, device.state);
  const sensor = device.category === "датчик";
  const alarm = device.state === "спрацював";
  const active = isOn(device) || device.state === "відімкнено" || device.state === "замкнено";
  const a = device.actions;

  const send = async (action, val) => {
    setBusy(true);
    try {
      const updated = await api(`/api/devices/${device.device_id}/command`, { method: "POST", body: { action, value: val } });
      onChange?.(updated);
    } catch (e) {
      toast({ type: "error", title: "Команду не виконано", text: e.message });
      setValue(device.value ?? 0);
    } finally {
      setBusy(false);
    }
  };

  // Головна дія плитки
  const primary = () => {
    if (busy) return;
    if (a.includes("увімкнути")) send(isOn(device) ? "вимкнути" : "увімкнути");
    else if (a.includes("замкнути")) send(device.state === "замкнено" ? "відімкнути" : "замкнути");
  };

  const simulate = async (e) => {
    e.stopPropagation();
    setBusy(true);
    try {
      const res = await api(`/api/devices/${device.device_id}/simulate`, { method: "POST" });
      window.dispatchEvent(new CustomEvent("incident:seen", { detail: res.event.event_id }));
      toast({ type: res.incident ? "alert" : "info", title: res.incident ? "Тривога!" : "Подію зафіксовано", text: res.event.description });
      onChange?.({ ...device, state: res.incident ? "спрацював" : "норма" });
      window.dispatchEvent(new Event("devices:changed"));
    } catch (err) {
      toast({ type: "error", title: "Помилка", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const clickable = a.includes("увімкнути") || a.includes("замкнути");
  const tileCls = alarm
    ? "bg-rose-50 ring-2 ring-rose-300"
    : active && !sensor
      ? "bg-surface ring-1 ring-brand-500/30 shadow-glow"
      : "bg-slate-100/80 ring-1 ring-transparent";
  const iconCls = alarm
    ? "bg-rose-500 text-white animate-pulse-ring"
    : sensor ? "bg-emerald-100 text-emerald-600"
      : active ? (ACCENT[device.type_name] || "bg-brand-100 text-brand-700") : "bg-slate-200 text-slate-500";

  return (
    <div className={`group relative flex flex-col rounded-2xl p-3.5 transition ${tileCls}`}>
      <div
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        onClick={clickable ? primary : undefined}
        onKeyDown={(e) => clickable && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), primary())}
        className={`flex-1 ${clickable ? "cursor-pointer" : ""} ${busy ? "opacity-60" : ""}`}
        aria-label={clickable ? `${device.name}: ${statusText(device)}` : undefined}
      >
        <div className="flex items-start justify-between">
          <span className={`inline-flex rounded-full p-2 transition ${iconCls}`}><Icon className="h-5 w-5" /></span>
          <Link to={`/app/devices/${device.device_id}`} onClick={(e) => e.stopPropagation()} title="Детальніше"
            className="rounded-lg p-1 text-slate-400 opacity-60 transition hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100">
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        <p className="mt-3 truncate text-sm font-semibold text-slate-900">{device.name}</p>
        <p className={`truncate text-xs ${alarm ? "font-medium text-rose-600" : "text-slate-500"}`}>{statusText(device)}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">{device.room_name} · {fmtPower(device.power_w)}</p>
      </div>

      {/* Додаткові елементи керування */}
      {a.includes("встановити значення") && isOn(device) && device.value_unit === "%" && (
        <input type="range" min="0" max="100" step="10" value={value} disabled={busy} aria-label="Яскравість"
          onChange={(e) => setValue(Number(e.target.value))}
          onMouseUp={() => send("встановити значення", value)} onTouchEnd={() => send("встановити значення", value)}
          onKeyUp={() => send("встановити значення", value)} className="mt-2 w-full" />
      )}
      {a.includes("встановити значення") && isOn(device) && device.value_unit === "°C" && (
        <div className="mt-2 flex items-center justify-between rounded-xl bg-slate-100 p-0.5">
          <button disabled={busy || value <= 5} onClick={() => { const v = value - 0.5; setValue(v); send("встановити значення", v); }}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-surface" aria-label="Менше"><Minus className="h-3.5 w-3.5" /></button>
          <span className="text-sm font-semibold text-slate-800">{value.toFixed(1)}°</span>
          <button disabled={busy || value >= 30} onClick={() => { const v = value + 0.5; setValue(v); send("встановити значення", v); }}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-surface" aria-label="Більше"><Plus className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {sensor && canSimulate && (
        <button onClick={simulate} disabled={busy}
          className="mt-2 inline-flex items-center justify-center gap-1 rounded-xl bg-surface px-2 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:text-slate-900">
          <Zap className="h-3.5 w-3.5 text-amber-500" />Симулювати подію
        </button>
      )}
    </div>
  );
}
