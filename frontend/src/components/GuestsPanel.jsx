import { useCallback, useEffect, useState } from "react";
import { Clock, KeyRound, Pencil, Play, Plus, Power, RotateCcw, Trash2, UserPlus, UserRound } from "lucide-react";
import DurationPicker from "./DurationPicker.jsx";
import PermissionsEditor from "./PermissionsEditor.jsx";
import { useToast } from "./Toast.jsx";
import {
  Badge, Button, Card, ConfirmModal, EmptyState, ErrorBox, Input, Modal, PageLoader, PasswordInput, Switch,
} from "./ui.jsx";
import { initials } from "./Layout.jsx";
import { api } from "../lib/api.js";
import { formatLeft, untilText } from "../lib/duration.js";
import { useHome } from "../lib/home.jsx";

const STATE_TONE = { "діє": "green", "очікує": "blue", "закінчився": "amber", "деактивовано": "gray" };
const PURPOSES = ["Гості в гостях", "Догляд за котом", "Няня", "Прибирання", "Ремонт", "Кур’єр"];
const EMPTY = { first_name: "", last_name: "", email: "", password: "", purpose: "Гості в гостях" };

// Вкладка «Гості»: список гостей, активація / деактивація без видалення, термін дії та права
export default function GuestsPanel() {
  const { home } = useHome();
  const toast = useToast();
  const [guests, setGuests] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [activating, setActivating] = useState(null);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [g, d] = await Promise.all([
        api(`/api/homes/${home.home_id}/guests`),
        api(`/api/homes/${home.home_id}/devices`),
      ]);
      setGuests(g);
      setDevices(d);
      setSelected((prev) => (g.some((x) => x.guest_id === prev) ? prev : g[0]?.guest_id ?? null));
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000); // щохвилини оновлюємо «залишилось»
    return () => clearInterval(t);
  }, [load]);

  const guest = guests?.find((g) => g.guest_id === selected);
  const replace = (g) => setGuests((list) => list.map((x) => (x.guest_id === g.guest_id ? g : x)));
  const base = `/api/homes/${home.home_id}/guests`;

  const deactivate = async (g) => {
    try {
      replace(await api(`${base}/${g.guest_id}/deactivate`, { method: "PATCH" }));
      toast({ type: "success", title: "Доступ деактивовано", text: `${g.first_name} не зможе увійти, доки ви знову не активуєте доступ` });
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    }
  };

  const toggleArm = async (g, value) => {
    try {
      replace(await api(`${base}/${g.guest_id}`, { method: "PUT", body: { can_arm: value } }));
      toast({ type: "success", title: value ? "Гостю дозволено ставити на охорону" : "Дозвіл на охорону скасовано" });
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api(`${base}/${toDelete.guest_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Гостя видалено" });
      setToDelete(null);
      load();
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (!guests && !error) return <PageLoader />;

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" />Запросити гостя</Button>
      </div>
      <ErrorBox message={error} className="mb-4" />

      {guests && guests.length === 0 ? (
        <Card>
          <EmptyState icon={UserRound} title="Гостей ще немає"
            text="Надайте тимчасовий доступ няні, майстру чи друзям: лише до потрібних пристроїв і лише на потрібний час."
            action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Запросити</Button>} />
        </Card>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-2">
            {(guests || []).map((g) => {
              const active = selected === g.guest_id;
              return (
                <button key={g.guest_id} onClick={() => setSelected(g.guest_id)}
                  className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${active ? "bg-brand-600 text-white shadow-glow" : "border border-slate-200 bg-surface hover:border-brand-300"}`}>
                  <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${active ? "bg-white/20" : "bg-sky-100 text-sky-700"}`}>
                    {initials(g)}
                    <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ${active ? "ring-brand-600" : "ring-surface"} ${g.state === "діє" ? "bg-emerald-500" : "bg-slate-400"}`} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-medium ${active ? "text-white" : "text-slate-900"}`}>{g.first_name} {g.last_name}</span>
                    <span className={`block truncate text-xs ${active ? "text-white/80" : "text-slate-500"}`}>
                      {g.state === "діє" ? `ще ${formatLeft(g.minutes_left)}` : g.state} · {g.purpose}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {guest && (
            <div className="space-y-6">
              <Card className="p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-sky-100 text-lg font-semibold text-sky-700">{initials(guest)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                      {guest.first_name} {guest.last_name}
                      <button onClick={() => setEditing(guest)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Редагувати"><Pencil className="h-4 w-4" /></button>
                    </p>
                    <p className="text-sm text-slate-500">{guest.login}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge tone={STATE_TONE[guest.state]}>{guest.state}</Badge>
                      <Badge tone="violet">{guest.purpose}</Badge>
                      {!guest.is_active && <Badge tone="red">заблоковано адміністратором</Badge>}
                    </div>
                  </div>
                  <Button variant="danger-ghost" onClick={() => setToDelete(guest)}><Trash2 className="h-4 w-4" />Видалити</Button>
                </div>

                {/* Термін дії */}
                <div className={`mt-5 flex flex-wrap items-center gap-4 rounded-2xl p-4 ${guest.state === "діє" ? "bg-emerald-50" : "bg-slate-50"}`}>
                  <span className={`rounded-xl p-2.5 ${guest.state === "діє" ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"}`}><Clock className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    {guest.state === "діє" ? (
                      <>
                        <p className="font-semibold text-slate-900">Доступ діє ще {formatLeft(guest.minutes_left)}</p>
                        <p className="text-sm text-slate-500">до {untilText(guest.minutes_left)}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-slate-900">{guest.state === "деактивовано" ? "Доступ деактивовано" : guest.state === "очікує" ? "Доступ ще не почався" : "Термін доступу закінчився"}</p>
                        <p className="text-sm text-slate-500">Обліковий запис і права збережено — активуйте, коли гість повернеться</p>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {guest.state === "діє" ? (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => setActivating(guest)}><RotateCcw className="h-4 w-4" />Змінити термін</Button>
                        <Button size="sm" variant="secondary" onClick={() => deactivate(guest)}><Power className="h-4 w-4" />Деактивувати</Button>
                      </>
                    ) : (
                      <Button size="sm" onClick={() => setActivating(guest)}><Play className="h-4 w-4" />Активувати</Button>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">Ставити будинок на охорону</p>
                    <p className="text-xs text-slate-500">Гість зможе увімкнути «Охорону» і зняти її (будинок перейде в «Немає вдома»). PIN-код потрібен</p>
                  </div>
                  <Switch checked={guest.can_arm} onChange={(v) => toggleArm(guest, v)} label="Ставити на охорону" />
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400"><KeyRound className="h-3.5 w-3.5" />Код запрошення: <span className="font-mono text-slate-600">{guest.access_code}</span></p>
              </Card>

              <PermissionsEditor key={guest.guest_id} member={guest} devices={devices} onSaved={replace}
                endpoint={`${base}/${guest.guest_id}/permissions`}
                hint="Гість бачить лише вибрані пристрої; режими, сценарії та журнал йому недоступні" />
            </div>
          )}
        </div>
      )}

      <AddGuestModal open={adding} base={base} devices={devices} onClose={() => setAdding(false)}
        onSaved={(g) => { setAdding(false); toast({ type: "success", title: "Гостя запрошено", text: `Доступ діє ${formatLeft(g.minutes_left + 1)}` }); load().then(() => setSelected(g.guest_id)); }} />
      <ActivateModal guest={activating} base={base} onClose={() => setActivating(null)}
        onSaved={(g) => { setActivating(null); replace(g); toast({ type: "success", title: "Доступ активовано", text: `${g.first_name}: до ${untilText(g.minutes_left)}` }); }} />
      <EditGuestModal guest={editing} base={base} onClose={() => setEditing(null)} onSaved={(g) => { setEditing(null); replace(g); }} />
      <ConfirmModal open={!!toDelete} title="Видалити гостя назавжди?" confirmText="Видалити"
        text={`Обліковий запис ${toDelete?.first_name} ${toDelete?.last_name} буде видалено. Якщо гість ще повернеться — краще просто деактивуйте доступ.`}
        onConfirm={remove} onClose={() => setToDelete(null)} loading={busy} />
    </div>
  );
}

function AddGuestModal({ open, base, devices, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [minutes, setMinutes] = useState(4320);
  const [allowed, setAllowed] = useState({});
  const [canArm, setCanArm] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) { setForm(EMPTY); setAllowed({}); setCanArm(false); setError(""); } }, [open]);
  const set = (f) => (e) => setForm({ ...form, [f]: e.target.value });
  const actuators = devices.filter((d) => d.category !== "датчик");

  const submit = async (e) => {
    e.preventDefault();
    if (form.password.length < 8) return setError("Пароль має містити щонайменше 8 символів");
    setSaving(true);
    setError("");
    try {
      const permissions = Object.entries(allowed).filter(([, v]) => v)
        .map(([id]) => ({ device_id: Number(id), can_view: true, can_control: true }));
      onSaved(await api(base, { method: "POST", body: { ...form, email: form.email.trim(), purpose: form.purpose.trim(), duration_minutes: minutes, can_arm: canArm, permissions } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} size="lg" title="Запросити гостя" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Скасувати</Button><Button type="submit" form="guest-form" loading={saving}>Надати доступ</Button></>}>
      <form id="guest-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Ім’я" required value={form.first_name} onChange={set("first_name")} />
          <Input label="Прізвище" required value={form.last_name} onChange={set("last_name")} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Email для входу" type="email" required value={form.email} onChange={set("email")} />
          <PasswordInput label="Пароль" required minLength={8} value={form.password} onChange={set("password")} hint="Мінімум 8 символів" />
        </div>
        <div>
          <Input label="Мета візиту" required maxLength={100} value={form.purpose} onChange={set("purpose")} list="guest-purposes" />
          <datalist id="guest-purposes">{PURPOSES.map((p) => <option key={p} value={p} />)}</datalist>
        </div>
        <DurationPicker value={minutes} onChange={setMinutes} />
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Чим гість може керувати</span>
          <div className="flex flex-wrap gap-1.5">
            {actuators.map((d) => (
              <button type="button" key={d.device_id} onClick={() => setAllowed((a) => ({ ...a, [d.device_id]: !a[d.device_id] }))}
                className={`rounded-full px-3 py-1 text-sm transition ${allowed[d.device_id] ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                {d.name} <span className="opacity-60">· {d.room_name}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Детальніше (лише перегляд, датчики) — після створення, у таблиці прав</p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
          <span className="text-sm text-slate-700">Дозволити ставити будинок на охорону й знімати з неї</span>
          <Switch checked={canArm} onChange={setCanArm} label="Ставити на охорону" />
        </div>
        <ErrorBox message={error} />
      </form>
    </Modal>
  );
}

function ActivateModal({ guest, base, onClose, onSaved }) {
  const [minutes, setMinutes] = useState(4320);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (guest) setError(""); }, [guest]);

  const submit = async () => {
    setSaving(true);
    try {
      onSaved(await api(`${base}/${guest.guest_id}/activate`, { method: "PATCH", body: { duration_minutes: minutes } }));
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!guest} title={guest?.state === "діє" ? "Змінити термін доступу" : "Активувати доступ"} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Скасувати</Button><Button onClick={submit} loading={saving}><Play className="h-4 w-4" />Активувати</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {guest?.first_name} {guest?.last_name} зможе увійти зі своїм паролем. Права на пристрої залишаться такими, як були.
        </p>
        <DurationPicker value={minutes} onChange={setMinutes} />
        <ErrorBox message={error} />
      </div>
    </Modal>
  );
}

function EditGuestModal({ guest, base, onClose, onSaved }) {
  const [form, setForm] = useState({ first_name: "", last_name: "", purpose: "" });
  const [error, setError] = useState("");
  useEffect(() => { if (guest) { setForm({ first_name: guest.first_name, last_name: guest.last_name, purpose: guest.purpose }); setError(""); } }, [guest]);
  const set = (f) => (e) => setForm({ ...form, [f]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try { onSaved(await api(`${base}/${guest.guest_id}`, { method: "PUT", body: form })); } catch (err) { setError(err.message); }
  };
  return (
    <Modal open={!!guest} title="Дані гостя" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Скасувати</Button><Button type="submit" form="guest-edit">Зберегти</Button></>}>
      <form id="guest-edit" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Ім’я" required value={form.first_name} onChange={set("first_name")} />
          <Input label="Прізвище" required value={form.last_name} onChange={set("last_name")} />
        </div>
        <Input label="Мета візиту" required maxLength={100} value={form.purpose} onChange={set("purpose")} />
        <ErrorBox message={error} />
      </form>
    </Modal>
  );
}
