import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown, Clock, Pencil, Play, Plus, Radar, Timer, Trash2, Workflow, X,
} from "lucide-react";
import ScenarioIcon from "../components/ScenarioIcon.jsx";
import { useToast } from "../components/Toast.jsx";
import {
  Badge, Button, Card, ConfirmModal, EmptyState, ErrorBox, Input, Modal, PageHeader, PageLoader, Select, Switch,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { fmtDateTime } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";
import { actionText, REPEATS, triggerText } from "../lib/scenarios.js";

const STATUS_TONE = { "активний": "green", "вимкнений": "gray", "чернетка": "amber" };

// Сторінка «Автоматизація»: список сценаріїв, запуск, увімкнення/вимкнення, конструктор
export default function Scenarios() {
  const { user } = useAuth();
  const { home } = useHome();
  const toast = useToast();
  const isOwner = user.role === ROLES.OWNER;
  const [items, setItems] = useState(null);
  const [devices, setDevices] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);   // null | "new" | scenario
  const [deleting, setDeleting] = useState(null);
  const [running, setRunning] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([
        api(`/api/homes/${home.home_id}/scenarios`),
        api(`/api/homes/${home.home_id}/devices`),
      ]);
      setItems(s);
      setDevices(d);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id]);

  useEffect(() => { load(); }, [load]);

  const unitOf = useMemo(() => Object.fromEntries(devices.map((d) => [d.device_id, d.value_unit])), [devices]);

  const run = async (s) => {
    setRunning(s.scenario_id);
    try {
      const r = await api(`/api/scenarios/${s.scenario_id}/run`, { method: "POST" });
      const parts = [`виконано ${r.executed}`];
      if (r.scheduled) parts.push(`відкладено ${r.scheduled}`);
      if (r.failed) parts.push(`помилок ${r.failed}`);
      toast({ type: r.failed ? "error" : "success", title: `«${s.name}» запущено`, text: parts.join(", ") });
      window.dispatchEvent(new Event("devices:changed"));
    } catch (e) {
      toast({ type: "error", title: "Не вдалося запустити", text: e.message });
    } finally {
      setRunning(null);
    }
  };

  const toggle = async (s) => {
    const status = s.status === "активний" ? "вимкнений" : "активний";
    try {
      const updated = await api(`/api/scenarios/${s.scenario_id}/status`, { method: "PATCH", body: { status } });
      setItems((list) => list.map((x) => (x.scenario_id === s.scenario_id ? updated : x)));
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    }
  };

  const remove = async () => {
    try {
      await api(`/api/scenarios/${deleting.scenario_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Сценарій видалено" });
      setDeleting(null);
      load();
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    }
  };

  if (error) return <ErrorBox message={error} />;
  if (!items) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Автоматизація"
        subtitle="Сценарії виконують кілька дій одним дотиком, за розкладом або коли спрацьовує датчик"
        actions={isOwner && <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Новий сценарій</Button>}
      />

      {items.length === 0 ? (
        <EmptyState icon={Workflow} title="Сценаріїв ще немає"
          text={isOwner ? "Створіть перший: наприклад, «Нічний режим» о 23:00 вимикає світло і замикає двері." : "Власник будинку ще не створив сценаріїв."}
          action={isOwner && <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Створити</Button>} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((s) => (
            <Card key={s.scenario_id} className="flex min-w-0 flex-col p-5">
              <div className="flex items-start gap-3">
                <ScenarioIcon name={s.name} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold text-slate-900">{s.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
                    {s.trigger_type === "розклад" ? <Clock className="h-3.5 w-3.5" /> : <Radar className="h-3.5 w-3.5" />}
                    <span className="truncate">{triggerText(s)}</span>
                  </p>
                </div>
                {isOwner
                  ? <Switch checked={s.status === "активний"} onChange={() => toggle(s)} label={`Автоматичний запуск «${s.name}»`} />
                  : <Badge tone={STATUS_TONE[s.status]}>{s.status}</Badge>}
              </div>

              <ol className="mt-4 flex-1 space-y-1.5 text-sm">
                {s.actions.map((a) => (
                  <li key={a.step_no} className="flex items-center gap-2 text-slate-600">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-500">{a.step_no}</span>
                    <span className="truncate">{a.device_name}</span>
                    <span className="ml-auto shrink-0 font-medium text-slate-800">{actionText(a, unitOf[a.device_id])}</span>
                    {a.delay_sec > 0 && <span className="flex shrink-0 items-center gap-0.5 text-xs text-slate-400"><Timer className="h-3 w-3" />{a.delay_sec} с</span>}
                  </li>
                ))}
              </ol>

              <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4">
                <Button size="sm" onClick={() => run(s)} loading={running === s.scenario_id}>
                  <Play className="h-4 w-4" />Запустити
                </Button>
                {isOwner && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)} aria-label="Редагувати"><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(s)} aria-label="Видалити"><Trash2 className="h-4 w-4" /></Button>
                  </>
                )}
                <span className="ml-auto text-xs text-slate-400">
                  {s.activated_at ? `з ${fmtDateTime(s.activated_at)}` : s.status}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <ScenarioEditor
          homeId={home.home_id}
          scenario={editing === "new" ? null : editing}
          devices={devices}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      <ConfirmModal open={!!deleting} title="Видалити сценарій?" text={deleting && `Сценарій «${deleting.name}» буде видалено.`}
        onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  );
}

// ---------- Конструктор сценарію ----------

const emptyAction = () => ({ device_id: "", action: "", target_value: "", delay_sec: 0 });

function ScenarioEditor({ homeId, scenario, devices, onClose, onSaved }) {
  const toast = useToast();
  const actuators = devices.filter((d) => d.category !== "датчик");
  const sensors = devices.filter((d) => d.category === "датчик");
  const [form, setForm] = useState(() => scenario ? {
    name: scenario.name, trigger_type: scenario.trigger_type,
    schedule_time: (scenario.schedule_time || "07:00").slice(0, 5), schedule_repeat: scenario.schedule_repeat || "щодня",
    trigger_device_id: scenario.trigger_device_id || "", status: scenario.status,
    actions: scenario.actions.map((a) => ({ device_id: a.device_id, action: a.action, target_value: a.target_value ?? "", delay_sec: a.delay_sec })),
  } : {
    name: "", trigger_type: "розклад", schedule_time: "07:00", schedule_repeat: "щодня",
    trigger_device_id: sensors[0]?.device_id || "", status: "активний", actions: [emptyAction()],
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setAction = (i, patch) => setForm((f) => ({ ...f, actions: f.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const deviceById = (id) => devices.find((d) => d.device_id === Number(id));
  const usedIds = form.actions.map((a) => Number(a.device_id));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.actions.some((a) => !a.device_id || !a.action)) { setError("Для кожного кроку оберіть пристрій і дію"); return; }
    const body = {
      name: form.name.trim(), trigger_type: form.trigger_type, status: form.status,
      schedule_time: form.trigger_type === "розклад" ? form.schedule_time : null,
      schedule_repeat: form.trigger_type === "розклад" ? form.schedule_repeat : null,
      trigger_device_id: form.trigger_type === "подія датчика" ? Number(form.trigger_device_id) || null : null,
      actions: form.actions.map((a) => ({
        device_id: Number(a.device_id), action: a.action, delay_sec: Number(a.delay_sec) || 0,
        target_value: a.action === "встановити значення" ? Number(a.target_value) : null,
      })),
    };
    setSaving(true);
    try {
      if (scenario) await api(`/api/scenarios/${scenario.scenario_id}`, { method: "PUT", body });
      else await api(`/api/homes/${homeId}/scenarios`, { method: "POST", body });
      toast({ type: "success", title: scenario ? "Сценарій збережено" : "Сценарій створено", text: body.name });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const trigger = form.trigger_type === "розклад"
    ? `О ${form.schedule_time} ${REPEATS[form.schedule_repeat]}`
    : `Коли спрацює «${deviceById(form.trigger_device_id)?.name || "датчик"}»`;

  return (
    <Modal open size="lg" title={scenario ? "Редагування сценарію" : "Новий сценарій"} onClose={onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Скасувати</Button>
        <Button type="submit" form="scenario-form" loading={saving}>Зберегти</Button>
      </>}>
      <form id="scenario-form" onSubmit={submit} className="space-y-5">
        <ErrorBox message={error} />
        <Input label="Назва" required maxLength={100} placeholder="Напр., Ранкове пробудження"
          value={form.name} onChange={(e) => set({ name: e.target.value })} />

        {/* Крок 1 — коли */}
        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">1. Коли запускати</h4>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {[["розклад", "За розкладом", Clock], ["подія датчика", "Подія датчика", Radar]].map(([value, label, Icon]) => (
              <button type="button" key={value} onClick={() => set({ trigger_type: value })}
                disabled={value === "подія датчика" && sensors.length === 0}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition disabled:opacity-40 ${
                  form.trigger_type === value ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}>
                <Icon className="h-4 w-4" />{label}
              </button>
            ))}
          </div>
          {form.trigger_type === "розклад" ? (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Час" type="time" required value={form.schedule_time} onChange={(e) => set({ schedule_time: e.target.value })} />
              <Select label="Повторювати" value={form.schedule_repeat} onChange={(e) => set({ schedule_repeat: e.target.value })}>
                {Object.entries(REPEATS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </div>
          ) : (
            <Select label="Датчик" value={form.trigger_device_id} onChange={(e) => set({ trigger_device_id: e.target.value })}>
              {sensors.map((d) => <option key={d.device_id} value={d.device_id}>{d.name} — {d.room_name}</option>)}
            </Select>
          )}
        </section>

        {/* Крок 2 — що робити */}
        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">2. Що зробити</h4>
          <div className="space-y-2">
            {form.actions.map((a, i) => {
              const d = deviceById(a.device_id);
              const actions = d ? d.actions.filter((x) => x !== "симулювати подію") : [];
              return (
                <div key={i} className="flex flex-wrap items-end gap-2 rounded-xl sm:flex-nowrap border border-slate-200 p-3">
                  <span className="mb-2 flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{i + 1}</span>
                  <div className="min-w-[140px] flex-1">
                    <Select label="Пристрій" value={a.device_id}
                      onChange={(e) => setAction(i, { device_id: e.target.value, action: deviceById(e.target.value)?.actions[0] || "", target_value: "" })}>
                      <option value="">— оберіть —</option>
                      {actuators.map((x) => (
                        <option key={x.device_id} value={x.device_id} disabled={usedIds.includes(x.device_id) && Number(a.device_id) !== x.device_id}>
                          {x.name} — {x.room_name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="w-36">
                    <Select label="Дія" value={a.action} onChange={(e) => setAction(i, { action: e.target.value })} disabled={!d}>
                      {actions.map((x) => <option key={x} value={x}>{x}</option>)}
                    </Select>
                  </div>
                  {a.action === "встановити значення" && (
                    <div className="w-20">
                      <Input label={d?.value_unit || "Значення"} type="number" step="0.5" required
                        min={d?.value_unit === "°C" ? 5 : 0} max={d?.value_unit === "°C" ? 30 : 100}
                        value={a.target_value} onChange={(e) => setAction(i, { target_value: e.target.value })} />
                    </div>
                  )}
                  <div className="w-[88px]">
                    <Input label="Затримка, с" type="number" min={0} max={3600}
                      value={a.delay_sec} onChange={(e) => setAction(i, { delay_sec: e.target.value })} />
                  </div>
                  <button type="button" onClick={() => set({ actions: form.actions.filter((_, j) => j !== i) })}
                    disabled={form.actions.length === 1} aria-label="Прибрати крок"
                    className="mb-1 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-30">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
          <Button type="button" variant="ghost" size="sm" className="mt-2" disabled={form.actions.length >= 20}
            onClick={() => set({ actions: [...form.actions, emptyAction()] })}>
            <Plus className="h-4 w-4" />Додати крок
          </Button>
        </section>

        {/* Візуальне превʼю ланцюжка */}
        <section className="rounded-2xl bg-slate-50 p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Як це працюватиме</h4>
          <div className="flex flex-col items-start gap-1 text-sm">
            <span className="rounded-lg bg-brand-600 px-3 py-1.5 font-medium text-white">{trigger}</span>
            {form.actions.filter((a) => a.device_id).map((a, i) => (
              <div key={i} className="flex flex-col items-start gap-1">
                <ArrowDown className="ml-3 h-4 w-4 text-slate-300" />
                <span className="rounded-lg border border-slate-200 bg-surface px-3 py-1.5 text-slate-700">
                  {a.delay_sec > 0 && <span className="text-slate-400">через {a.delay_sec} с · </span>}
                  {deviceById(a.device_id)?.name}: <b>{a.action === "встановити значення" ? `${a.target_value || "?"} ${deviceById(a.device_id)?.value_unit || ""}` : a.action}</b>
                </span>
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
          <div>
            <p className="text-sm font-medium text-slate-900">Запускати автоматично</p>
            <p className="text-xs text-slate-500">Вимкнений сценарій можна запустити лише вручну</p>
          </div>
          <Switch checked={form.status === "активний"} onChange={(v) => set({ status: v ? "активний" : "вимкнений" })}
            label="Запускати автоматично" />
        </div>
      </form>
    </Modal>
  );
}
