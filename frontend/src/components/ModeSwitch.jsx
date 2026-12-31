import { useState } from "react";
import { DoorClosed, Home, ShieldCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { useHome } from "../lib/home.jsx";
import { useToast } from "./Toast.jsx";
import { Button, ErrorBox, Modal, PasswordInput } from "./ui.jsx";

// Перемикач режиму будинку. Вхід в «Охорону» і вихід з неї — з PIN-кодом власника.
// Власник обирає будь-який режим; член сім'ї та гість (з дозволом) лише ставлять на охорону
// і знімають з неї — тоді будинок переходить у «Немає вдома». «Вдома» вмикає тільки власник.
export const MODES = [
  { value: "Вдома", icon: Home, active: "bg-emerald-600 text-white" },
  { value: "Немає вдома", icon: DoorClosed, active: "bg-amber-500 text-white" },
  { value: "Охорона", icon: ShieldCheck, active: "bg-rose-600 text-white" },
];

export default function ModeSwitch() {
  const { home, updateHome } = useHome();
  const { user } = useAuth();
  const isOwner = user.role === ROLES.OWNER;
  const canArm = isOwner || user.can_arm;

  // Чи доступна кнопка режиму цьому користувачу (і підказка, чому ні)
  const access = (mode) => {
    if (mode === home.mode) return { ok: true };
    if (isOwner) return { ok: true };
    if (!canArm) return { ok: false, hint: "Немає дозволу змінювати режим" };
    if (mode === "Охорона") return { ok: true };
    if (mode === "Немає вдома" && home.mode === "Охорона") return { ok: true, hint: "Зняти з охорони" };
    return { ok: false, hint: "Цей режим вмикає лише власник" };
  };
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
      window.dispatchEvent(new Event("devices:changed")); // замки могли замкнутися автоматично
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
        {MODES.map(({ value, icon: Icon, active }) => {
          const { ok, hint } = access(value);
          return (
          <button
            key={value}
            disabled={!ok || loading}
            title={hint}
            onClick={() => choose(value)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed ${home.mode === value ? active : "text-slate-600 hover:bg-slate-100"}`}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{value}</span>
          </button>
          );
        })}
      </div>

      <Modal
        open={pending !== null}
        title={pending === "Охорона" ? "Увімкнення охорони" : pending === "Немає вдома" && !isOwner ? "Зняття з охорони" : "Вимкнення охорони"}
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
          <p className="text-sm text-slate-600">
            Введіть PIN-код власника будинку, щоб змінити режим охорони.
            {pending === "Охорона" && " Усі замки буде замкнено автоматично."}
            {!isOwner && pending === "Немає вдома" && " Після зняття з охорони будинок залишиться в режимі «Немає вдома»."}
          </p>
          <PasswordInput label="PIN-код" inputMode="numeric" autoFocus maxLength={6} value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
          <ErrorBox message={error} />
        </form>
      </Modal>
    </>
  );
}
