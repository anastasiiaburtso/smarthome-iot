import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Gamepad2, Plus, Save, Trash2, UserPlus, Users } from "lucide-react";
import { initials } from "../components/Layout.jsx";
import { useToast } from "../components/Toast.jsx";
import {
  Badge, Button, Card, ConfirmModal, EmptyState, ErrorBox, Input, Modal, PageHeader, PageLoader, PasswordInput, Select, Switch,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { deviceIcon } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";

const RELATIONS = ["чоловік", "дружина", "син", "донька", "мама", "тато", "брат", "сестра", "бабуся", "дідусь", "інше"];
const EMPTY = { first_name: "", last_name: "", email: "", password: "", relation: "донька", can_change_mode: false };

// Сторінка «Доступ»: члени сім'ї та їхні права на окремі пристрої (FR-02, FR-03)
export default function Access() {
  const { home } = useHome();
  const toast = useToast();
  const [members, setMembers] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, d] = await Promise.all([
        api(`/api/homes/${home.home_id}/members`),
        api(`/api/homes/${home.home_id}/devices`),
      ]);
      setMembers(m);
      setDevices(d);
      setSelected((prev) => (m.some((x) => x.member_id === prev) ? prev : m[0]?.member_id ?? null));
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id]);

  useEffect(() => { load(); }, [load]);

  const member = members?.find((m) => m.member_id === selected);

  const replace = (m) => setMembers((list) => list.map((x) => (x.member_id === m.member_id ? m : x)));

  const toggleSetting = async (field, value) => {
    try {
      replace(await api(`/api/homes/${home.home_id}/members/${member.member_id}`, { method: "PUT", body: { [field]: value } }));
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/api/homes/${home.home_id}/members/${toDelete.member_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Доступ скасовано", text: `${toDelete.first_name} більше не має доступу до будинку` });
      setToDelete(null);
      load();
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (!members && !error) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title="Доступ"
        subtitle="Члени сім’ї бачать і керують лише тими пристроями, які ви їм дозволите"
        actions={<Button onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" />Додати члена сім’ї</Button>}
      />
      <ErrorBox message={error} className="mb-4" />

      {members && members.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="Ви поки єдиний користувач будинку"
            text="Додайте членів сім’ї: кожен отримає власний вхід і доступ до вибраних пристроїв."
            action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Додати</Button>} />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          {/* Список членів сім'ї */}
          <div className="space-y-2">
            {(members || []).map((m) => (
              <button key={m.member_id} onClick={() => setSelected(m.member_id)}
                className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${selected === m.member_id ? "bg-brand-600 text-white shadow-glow" : "border border-slate-200 bg-surface hover:border-brand-300"}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${selected === m.member_id ? "bg-white/20" : "bg-brand-100 text-brand-700"}`}>{initials(m)}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-medium ${selected === m.member_id ? "text-white" : "text-slate-900"}`}>{m.first_name} {m.last_name}</span>
                  <span className={`block truncate text-xs ${selected === m.member_id ? "text-white/80" : "text-slate-500"}`}>{m.relation} · пристроїв: {m.permissions.length}</span>
                </span>
              </button>
            ))}
          </div>

          {member && (
            <div className="space-y-6">
              <Card className="p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-lg font-semibold text-brand-700">{initials(member)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold text-slate-900">{member.first_name} {member.last_name}</p>
                    <p className="text-sm text-slate-500">{member.login}</p>
                    <div className="mt-1 flex gap-1.5">
                      <Badge tone="violet">{member.relation}</Badge>
                      {!member.is_active && <Badge tone="red">заблоковано адміністратором</Badge>}
                    </div>
                  </div>
                  <Button variant="danger-ghost" onClick={() => setToDelete(member)}><Trash2 className="h-4 w-4" />Скасувати доступ</Button>
                </div>
                <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                    <span>
                      <span className="block text-sm font-medium text-slate-900">Змінювати режим будинку</span>
                      <span className="block text-xs text-slate-500">«Вдома», «Немає вдома», «Охорона» (з PIN)</span>
                    </span>
                    <Switch checked={member.can_change_mode} onChange={(v) => toggleSetting("can_change_mode", v)} label="Змінювати режим" />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                    <span>
                      <span className="block text-sm font-medium text-slate-900">Отримувати тривоги</span>
                      <span className="block text-xs text-slate-500">Сповіщення про інциденти</span>
                    </span>
                    <Switch checked={member.receives_alerts} onChange={(v) => toggleSetting("receives_alerts", v)} label="Отримувати тривоги" />
                  </label>
                </div>
              </Card>

              <PermissionsEditor key={member.member_id} member={member} devices={devices} homeId={home.home_id} onSaved={replace} />
            </div>
          )}
        </div>
      )}

      <AddMemberModal open={adding} homeId={home.home_id} onClose={() => setAdding(false)}
        onSaved={(m) => { setAdding(false); toast({ type: "success", title: "Члена сім’ї додано", text: "Тепер призначте йому пристрої" }); load().then(() => setSelected(m.member_id)); }} />

      <ConfirmModal open={!!toDelete} title="Скасувати доступ?" confirmText="Скасувати доступ"
        text={`Обліковий запис ${toDelete?.first_name} ${toDelete?.last_name} та всі його права буде видалено. Записи журналу залишаться.`}
        onConfirm={remove} onClose={() => setToDelete(null)} loading={busy} />
    </div>
  );
}

// Таблиця прав: перегляд / керування для кожного пристрою будинку
function PermissionsEditor({ member, devices, homeId, onSaved }) {
  const toast = useToast();
  const initial = useMemo(() => Object.fromEntries(member.permissions.map((p) => [p.device_id, p])), [member]);
  const [perms, setPerms] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(perms) !== JSON.stringify(initial);

  const set = (id, field, value) => {
    setPerms((prev) => {
      const cur = prev[id] || { device_id: id, can_view: false, can_control: false };
      const next = { ...cur, [field]: value };
      if (field === "can_control" && value) next.can_view = true;   // керування вимагає перегляду
      if (field === "can_view" && !value) next.can_control = false;
      return { ...prev, [id]: next };
    });
  };

  const setAll = (field, value) => {
    const next = {};
    devices.forEach((d) => {
      const cur = perms[d.device_id] || { device_id: d.device_id, can_view: false, can_control: false };
      next[d.device_id] = field === "can_control"
        ? { ...cur, can_control: value, can_view: value || cur.can_view }
        : { ...cur, can_view: value, can_control: value ? cur.can_control : false };
    });
    setPerms(next);
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await api(`/api/homes/${homeId}/members/${member.member_id}/permissions`, {
        method: "PUT", body: { permissions: Object.values(perms) },
      });
      onSaved(updated);
      toast({ type: "success", title: "Права збережено" });
    } catch (e) {
      toast({ type: "error", title: "Не вдалося зберегти", text: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold text-slate-900">Права на пристрої</h2>
          <p className="text-xs text-slate-500">Керування автоматично дає й перегляд</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setAll("can_view", true)}><Eye className="h-4 w-4" />Бачити все</Button>
          <Button size="sm" variant="secondary" onClick={() => setAll("can_view", false)}>Скинути</Button>
          <Button size="sm" onClick={save} loading={saving} disabled={!dirty}><Save className="h-4 w-4" />Зберегти</Button>
        </div>
      </div>
      {devices.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">У будинку ще немає пристроїв</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50/60">
              <tr>
                <th className="table-th">Пристрій</th>
                <th className="table-th">Кімната</th>
                <th className="table-th text-center"><span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" />Перегляд</span></th>
                <th className="table-th text-center"><span className="inline-flex items-center gap-1"><Gamepad2 className="h-3.5 w-3.5" />Керування</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((d) => {
                const p = perms[d.device_id] || {};
                const Icon = deviceIcon(d.type_name, d.state);
                const sensor = d.category === "датчик";
                return (
                  <tr key={d.device_id}>
                    <td className="table-td">
                      <span className="flex items-center gap-2.5">
                        <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600"><Icon className="h-4 w-4" /></span>
                        <span><span className="block font-medium text-slate-900">{d.name}</span><span className="text-xs text-slate-500">{d.type_name}</span></span>
                      </span>
                    </td>
                    <td className="table-td">{d.room_name}</td>
                    <td className="table-td text-center">
                      <Switch checked={!!p.can_view} onChange={(v) => set(d.device_id, "can_view", v)} label={`Перегляд: ${d.name}`} />
                    </td>
                    <td className="table-td text-center">
                      {sensor ? <span className="text-xs text-slate-400">датчик</span> : (
                        <Switch checked={!!p.can_control} onChange={(v) => set(d.device_id, "can_control", v)} label={`Керування: ${d.name}`} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function AddMemberModal({ open, homeId, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) { setForm(EMPTY); setCustom(""); setError(""); } }, [open]);
  const set = (f) => (e) => setForm({ ...form, [f]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (form.password.length < 8) return setError("Пароль має містити щонайменше 8 символів");
    const relation = form.relation === "інше" ? custom.trim() : form.relation;
    if (!relation) return setError("Вкажіть, ким вам доводиться ця людина");
    setSaving(true);
    setError("");
    try {
      onSaved(await api(`/api/homes/${homeId}/members`, { method: "POST", body: { ...form, email: form.email.trim(), relation } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title="Новий член сім’ї" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Скасувати</Button><Button type="submit" form="member-form" loading={saving}>Додати</Button></>}>
      <form id="member-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Ім’я" required value={form.first_name} onChange={set("first_name")} />
          <Input label="Прізвище" required value={form.last_name} onChange={set("last_name")} />
        </div>
        <Input label="Email для входу" type="email" required value={form.email} onChange={set("email")} />
        <PasswordInput label="Тимчасовий пароль" required minLength={8} value={form.password} onChange={set("password")}
          hint="Мінімум 8 символів. Передайте його члену сім’ї" />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Ким доводиться" value={form.relation} onChange={set("relation")}>
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </Select>
          {form.relation === "інше" && <Input label="Уточніть" maxLength={30} value={custom} onChange={(e) => setCustom(e.target.value)} />}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
          <span className="text-sm text-slate-700">Дозволити змінювати режим будинку</span>
          <Switch checked={form.can_change_mode} onChange={(v) => setForm({ ...form, can_change_mode: v })} label="Змінювати режим" />
        </label>
        <ErrorBox message={error} />
      </form>
    </Modal>
  );
}
