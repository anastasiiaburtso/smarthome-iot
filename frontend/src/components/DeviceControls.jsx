import { useEffect, useState } from "react";
import { Lock, LockOpen, Minus, Plus, Power, Zap } from "lucide-react";
import { api } from "../lib/api.js";
import { isOn } from "../lib/format.js";
import { useToast } from "./Toast.jsx";
import { Button } from "./ui.jsx";

// Кнопки керування пристроєм. Набір кнопок залежить від поля actions, яке повертає бекенд
export default function DeviceControls({ device, onChange, canSimulate, compact = false }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(device.value ?? 0);

  useEffect(() => { setValue(device.value ?? 0); }, [device.value]);

  const command = async (action, val) => {
    setBusy(true);
    try {
      const updated = await api(`/api/devices/${device.device_id}/command`, {
        method: "POST", body: { action, value: val },
      });
      onChange?.(updated);
    } catch (e) {
      toast({ type: "error", title: "Команду не виконано", text: e.message });
      setValue(device.value ?? 0);
    } finally {
      setBusy(false);
    }
  };

  const simulate = async () => {
    setBusy(true);
    try {
      const res = await api(`/api/devices/${device.device_id}/simulate`, { method: "POST" });
      // Повідомляємо центр тривог, що цю подію вже показали (щоб не було дубля)
      window.dispatchEvent(new CustomEvent("incident:seen", { detail: res.event.event_id }));
      toast({
        type: res.incident ? "alert" : "info",
        title: res.incident ? "Тривога!" : "Подію зафіксовано",
        text: res.event.description,
      });
      onChange?.({ ...device, state: res.incident ? "спрацював" : "норма" });
      window.dispatchEvent(new Event("devices:changed"));
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const a = device.actions;
  const isLock = a.includes("замкнути");
  const hasValue = a.includes("встановити значення");
  const unit = device.value_unit;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {a.includes("увімкнути") && (
        <Button
          size={compact ? "sm" : "md"}
          variant={isOn(device) ? "primary" : "secondary"}
          disabled={busy}
          onClick={() => command(isOn(device) ? "вимкнути" : "увімкнути")}
        >
          <Power className="h-4 w-4" />
          {isOn(device) ? "Вимкнути" : "Увімкнути"}
        </Button>
      )}

      {isLock && (
        <Button
          size={compact ? "sm" : "md"}
          variant={device.state === "замкнено" ? "secondary" : "primary"}
          disabled={busy}
          onClick={() => command(device.state === "замкнено" ? "відімкнути" : "замкнути")}
        >
          {device.state === "замкнено" ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          {device.state === "замкнено" ? "Відімкнути" : "Замкнути"}
        </Button>
      )}

      {hasValue && unit === "%" && (
        <div className="flex min-w-[140px] flex-1 items-center gap-2">
          <input
            type="range" min="0" max="100" step="10" value={value} disabled={busy}
            onChange={(e) => setValue(Number(e.target.value))}
            onMouseUp={() => command("встановити значення", value)}
            onTouchEnd={() => command("встановити значення", value)}
            onKeyUp={() => command("встановити значення", value)}
            className="w-full"
            aria-label="Яскравість"
          />
          <span className="w-10 text-right text-xs font-medium text-slate-600">{value}%</span>
        </div>
      )}

      {hasValue && unit === "°C" && (
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-surface p-0.5">
          <Button size="icon" variant="ghost" disabled={busy || value <= 5} onClick={() => { const v = value - 0.5; setValue(v); command("встановити значення", v); }} aria-label="Менше">
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-14 text-center text-sm font-semibold text-slate-800">{value.toFixed(1)}°</span>
          <Button size="icon" variant="ghost" disabled={busy || value >= 30} onClick={() => { const v = value + 0.5; setValue(v); command("встановити значення", v); }} aria-label="Більше">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      )}

      {canSimulate && device.category === "датчик" && (
        <Button size={compact ? "sm" : "md"} variant="secondary" disabled={busy} onClick={simulate}>
          <Zap className="h-4 w-4 text-amber-500" />
          Симулювати подію
        </Button>
      )}

      {a.length === 0 && device.category !== "датчик" && (
        <span className="text-xs text-slate-400">Лише перегляд</span>
      )}
    </div>
  );
}
