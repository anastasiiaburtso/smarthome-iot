import { useCallback, useEffect, useState } from "react";
import {
  Ban, Boxes, Building2, Cpu, LogOut, Pencil, Plus, Search, ShieldAlert, Trash2, UserCheck, Users,
} from "lucide-react";
import { Logo } from "../components/Layout.jsx";
import { useToast } from "../components/Toast.jsx";
import {
  Badge, Button, Card, ConfirmModal, ErrorBox, Input, Modal, PageHeader, PageLoader, Select, Stat, Tabs,
} from "../components/ui.jsx";
import { api, qs } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { ThemeToggle } from "../lib/theme.jsx";
import { fmtDateTime, fmtNum } from "../lib/format.js";

const TABS = [
  { value: "overview", label: "Огляд" },
  { value: "users", label: "Користувачі" },
  { value: "types", label: "Типи пристроїв" },
];

// Адмін-панель платформи: статистика, керування користувачами, каталог типів пристроїв
export default function Admin() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState("overview");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-surface/80 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <Badge tone="violet">Адміністрування</Badge>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="hidden text-sm text-slate-600 sm:inline">{user.first_name} {user.last_name}</span>
            <button onClick={logout} title="Вийти" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><LogOut className="h-5 w-5" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader title="Адмін-панель" subtitle="Керування користувачами та каталогом пристроїв платформи"
          actions={<Tabs tabs={TABS} value={tab} onChange={setTab} />} />
        {tab === "overview" && <Overview />}
        {tab === "users" && <UsersTab />}
        {tab === "types" && <TypesTab />}
      </main>
    </div>
  );
}

function Overview() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("/api/admin/stats").then(setStats).catch((e) => setError(e.message)); }, []);
  if (error) return <ErrorBox message={error} />;
  if (!stats) return <PageLoader />;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Users} label="Користувачів" value={stats.users_total} />
        <Stat icon={Building2} label="Будинків" value={stats.homes} tone="blue" />
        <Stat icon={Boxes} label="Пристроїв" value={stats.devices} tone="amber" />
        <Stat icon={ShieldAlert} label="Інцидентів за 24 год" value={stats.incidents_24h} hint={`подій за 24 год: ${stats.events_24h}`} tone="red" />
      </div>
      <Card className="p-5">
        <p className="mb-4 font-semibold text-slate-900">Користувачі за ролями</p>
        <ul className="space-y-3">
          {Object.entries(stats.users_by_role).map(([role, n]) => (
            <li key={role}>
              <div className="mb-1 flex justify-between text-sm"><span className="text-slate-700">{role}</span><span className="font-medium">{n}</span></div>
              <div className="h-2 rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${(n / stats.users_total) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function UsersTab() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api(`/api/admin/users${qs({ q, role })}`).then(setUsers).catch((e) => setError(e.message));
  }, [q, role]);

  useEffect(() => {
    const t = setTimeout(load, 250); // пошук із невеликою затримкою під час введення
    return () => clearTimeout(t);
  }, [load]);

  const toggleActive = async (u) => {
    try {
      await api(`/api/admin/users/${u.user_id}/active`, { method: "PATCH", body: { is_active: !u.is_active } });
      toast({ type: "success", title: u.is_active ? "Користувача заблоковано" : "Користувача розблоковано" });
      load();
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/api/admin/users/${toDelete.user_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Користувача видалено" });
      load();
    } catch (e) {
      toast({ type: "error", title: "Не вдалося видалити", text: e.message });
    } finally {
      setBusy(false);
      setToDelete(null);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className="field pl-9" placeholder="Пошук за email або ім’ям" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="field w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Усі ролі</option>
          <option>власник</option><option>член сім’ї</option><option>гість</option><option>адміністратор</option>
        </select>
      </div>
      <ErrorBox message={error} className="m-4" />
      {!users ? <PageLoader /> : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50/60">
              <tr>
                <th className="table-th">ID</th>
                <th className="table-th">Користувач</th>
                <th className="table-th">Роль</th>
                <th className="table-th">Будинків</th>
                <th className="table-th">Зареєстровано</th>
                <th className="table-th">Статус</th>
                <th className="table-th text-right">Дії</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.user_id} className="hover:bg-slate-50/60">
                  <td className="table-td text-slate-400">{u.user_id}</td>
                  <td className="table-td">
                    <p className="font-medium text-slate-900">{u.first_name} {u.last_name}</p>
                    <p className="text-xs text-slate-500">{u.login}</p>
                  </td>
                  <td className="table-td"><Badge tone={u.role === "адміністратор" ? "violet" : "teal"}>{u.role}</Badge></td>
                  <td className="table-td">{u.homes_count}</td>
                  <td className="table-td whitespace-nowrap text-slate-500">{fmtDateTime(u.created_at)}</td>
                  <td className="table-td"><Badge tone={u.is_active ? "green" : "red"}>{u.is_active ? "активний" : "заблоковано"}</Badge></td>
                  <td className="table-td">
                    {u.user_id !== me.user_id && (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => toggleActive(u)}>
                          {u.is_active ? <><Ban className="h-4 w-4" />Заблокувати</> : <><UserCheck className="h-4 w-4" />Розблокувати</>}
                        </Button>
                        <Button size="icon" variant="danger-ghost" title="Видалити" onClick={() => setToDelete(u)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {users.length === 0 && <tr><td colSpan={7} className="table-td py-8 text-center text-slate-500">Нікого не знайдено</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmModal open={!!toDelete} title="Видалити користувача?"
        text={`${toDelete?.login}: обліковий запис і права доступу буде видалено, записи журналу залишаться. Власника з будинками видалити не можна — його можна заблокувати.`}
        onConfirm={remove} onClose={() => setToDelete(null)} loading={busy} />
    </Card>
  );
}

const EMPTY_TYPE = { name: "", category: "виконавчий", nominal_power_w: "10", value_unit: "" };

function TypesTab() {
  const toast = useToast();
  const [types, setTypes] = useState(null);
  const [edit, setEdit] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const load = () => api("/api/device-types").then(setTypes).catch((e) => toast({ type: "error", title: "Помилка", text: e.message }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    const body = {
      name: edit.name.trim(), category: edit.category,
      nominal_power_w: Number(String(edit.nominal_power_w).replace(",", ".")),
      value_unit: edit.value_unit.trim() || null,
    };
    try {
      if (edit.type_id) await api(`/api/admin/device-types/${edit.type_id}`, { method: "PUT", body });
      else await api("/api/admin/device-types", { method: "POST", body });
      toast({ type: "success", title: "Тип збережено" });
      setEdit(null);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await api(`/api/admin/device-types/${toDelete.type_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Тип видалено" });
      load();
    } catch (err) {
      toast({ type: "error", title: "Не вдалося видалити", text: err.message });
    } finally {
      setSaving(false);
      setToDelete(null);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 p-4">
        <p className="text-sm text-slate-600">Каталог типів визначає категорію пристрою, номінальну потужність (для симулятора й енергоаналітики) та одиницю значення.</p>
        <Button onClick={() => { setEdit({ ...EMPTY_TYPE }); setFormError(""); }}><Plus className="h-4 w-4" />Новий тип</Button>
      </div>
      {!types ? <PageLoader /> : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50/60">
              <tr>
                <th className="table-th">Назва</th>
                <th className="table-th">Категорія</th>
                <th className="table-th text-right">Потужність, Вт</th>
                <th className="table-th">Одиниця</th>
                <th className="table-th text-right">Дії</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((t) => (
                <tr key={t.type_id} className="hover:bg-slate-50/60">
                  <td className="table-td"><span className="flex items-center gap-2 font-medium text-slate-900"><Cpu className="h-4 w-4 text-slate-400" />{t.name}</span></td>
                  <td className="table-td"><Badge tone={t.category === "датчик" ? "blue" : "teal"}>{t.category}</Badge></td>
                  <td className="table-td text-right">{fmtNum(t.nominal_power_w)}</td>
                  <td className="table-td">{t.value_unit || "—"}</td>
                  <td className="table-td">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" title="Редагувати"
                        onClick={() => { setEdit({ ...t, nominal_power_w: String(t.nominal_power_w), value_unit: t.value_unit || "" }); setFormError(""); }}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="danger-ghost" title="Видалити" onClick={() => setToDelete(t)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!edit} title={edit?.type_id ? "Редагувати тип" : "Новий тип пристрою"} onClose={() => setEdit(null)}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Скасувати</Button><Button type="submit" form="type-form" loading={saving}>Зберегти</Button></>}>
        {edit && (
          <form id="type-form" onSubmit={save} className="space-y-4">
            <Input label="Назва" required maxLength={40} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Select label="Категорія" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
                <option>виконавчий</option><option>датчик</option>
              </Select>
              <Input label="Потужність, Вт" inputMode="decimal" required value={edit.nominal_power_w} onChange={(e) => setEdit({ ...edit, nominal_power_w: e.target.value })} />
              <Input label="Одиниця" maxLength={10} placeholder="%, °C" value={edit.value_unit} onChange={(e) => setEdit({ ...edit, value_unit: e.target.value })} />
            </div>
            <p className="text-xs text-slate-500">Одиниця «%» вмикає регулятор яскравості, «°C» — налаштування температури.</p>
            <ErrorBox message={formError} />
          </form>
        )}
      </Modal>

      <ConfirmModal open={!!toDelete} title="Видалити тип?" text={`Тип «${toDelete?.name}» буде видалено. Тип, що використовується пристроями, видалити не можна.`}
        onConfirm={remove} onClose={() => setToDelete(null)} loading={saving} />
    </Card>
  );
}
