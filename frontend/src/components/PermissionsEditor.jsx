import { useMemo, useState } from "react";
import { Eye, Gamepad2, Save } from "lucide-react";
import { useToast } from "./Toast.jsx";
import { Button, Card, Switch } from "./ui.jsx";
import { api } from "../lib/api.js";
import { deviceIcon } from "../lib/format.js";

// Таблиця прав: перегляд / керування для кожного пристрою будинку
export default function PermissionsEditor({ member, devices, endpoint, onSaved, hint }) {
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
      const updated = await api(endpoint, {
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
          <p className="text-xs text-slate-500">{hint || "Керування автоматично дає й перегляд"}</p>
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
