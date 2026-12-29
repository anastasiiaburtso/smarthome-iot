import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { MAX_MINUTES, MIN_MINUTES, PRESETS, UNITS, untilText } from "../lib/duration.js";

/** Вибір тривалості доступу: швидкі варіанти або власне значення (хвилини … місяці). */
export default function DurationPicker({ value, onChange }) {
  const [amount, setAmount] = useState(3);
  const [unit, setUnit] = useState(1440);

  // Власне значення → хвилини
  useEffect(() => {
    const n = Number(amount);
    if (n > 0) onChange(Math.round(n * unit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, unit]);

  const pick = (minutes) => {
    const best = [...UNITS].reverse().find((u) => minutes % u.value === 0) || UNITS[0];
    setUnit(best.value);
    setAmount(minutes / best.value);
  };

  const invalid = value < MIN_MINUTES || value > MAX_MINUTES;
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">Тривалість доступу</span>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button type="button" key={p.minutes} onClick={() => pick(p.minutes)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition ${value === p.minutes ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)}
          aria-label="Кількість" className="field w-24" />
        <select value={unit} onChange={(e) => setUnit(Number(e.target.value))} aria-label="Одиниця часу" className="field w-36">
          {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
        </select>
      </div>
      <p className={`mt-2 flex items-center gap-1.5 text-xs ${invalid ? "text-rose-600" : "text-slate-500"}`}>
        <CalendarClock className="h-3.5 w-3.5" />
        {invalid ? "Від 5 хвилин до 1 року" : `Діятиме з цієї миті до ${untilText(value)}`}
      </p>
    </div>
  );
}
