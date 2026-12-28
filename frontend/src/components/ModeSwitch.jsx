import { useState } from "react";
import { DoorClosed, Home, ShieldCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { useHome } from "../lib/home.jsx";
import { useToast } from "./Toast.jsx";
import { Button, ErrorBox, Modal, PasswordInput } from "./ui.jsx";

// Перемикач режиму будинку. Вхід в «Охорону» і вихід з неї — з PIN-кодом власника
export const MODES = [
  { value: "Вдома", icon: Home, active: "bg-emerald-600 text-white" },
  { value: "Немає вдома", icon: DoorClosed, active: "bg-amber-500 text-white" },
  { value: "Охорона", icon: ShieldCheck, active: "bg-rose-600 text-white" },
];

export default function ModeSwitch({ disabled }) {
  const { home, updateHome } = useHome();
  const toast = useToast();
  const [pending, setPending] = useState(null); // режим, що чекає на PIN
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const send = async (mode, pinCode) => {
    setLoading(true);
    setError("");
    try {
      const updated = await api(`/api/homes/${home.home_id}/mode`, { method: "PATCH", body: { mode, pin: pinCode } });
      updateHome(updated);
      setPending(null);
      setPin("");
      toast({ type: "success", title: `Режим: «${mode}»` });
    } catch (e) {
      if (pinCode !== undefined) setError(e.message);
      else toast({ type: "error", title: "Не вдалося змінити режим", text: e.message });
    } finally {
      setLoading(false);
    }
  };

  const choose = (mode) => {
    if (mode === home.mode) return;
    if (mode === "Охорона" || home.mode === "Охорона") {
      setPending(mode);
      setError("");
      setPin("");
    } else {
      send(mode);
    }
  };

  return (
    <>
      <div className="inline-flex rounded-xl border border-slate-200 bg-surface p-1 shadow-card">
        {MODES.map(({ value, icon: Icon, active }) => (
          <button
            key={value}
            disabled={disabled || loading}
            onClick={() => choose(value)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed ${home.mode === value ? active : "text-slate-600 hover:bg-slate-100"}`}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{value}</span>
          </button>
        ))}
      </div>

      <Modal
        open={pending !== null}
        title={pending === "Охорона" ? "Увімкнення охорони" : "Вимкнення охорони"}
        onClose={() => setPending(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>Скасувати</Button>
            <Button onClick={() => send(pending, pin)} loading={loading} disabled={pin.length < 4}>Підтвердити</Button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); if (pin.length >= 4) send(pending, pin); }} className="space-y-3">
          <p className="text-sm text-slate-600">Введіть PIN-код власника будинку, щоб змінити режим охорони.</p>
          <PasswordInput label="PIN-код" inputMode="numeric" autoFocus maxLength={6} value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
          <ErrorBox message={error} />
        </form>
      </Modal>
    </>
  );
}
