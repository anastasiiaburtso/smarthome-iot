import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Boxes, Pencil, Plus, Search, Trash2 } from "lucide-react";
import DeviceFormModal from "../components/DeviceFormModal.jsx";
import { useToast } from "../components/Toast.jsx";
import { Badge, Button, Card, ConfirmModal, EmptyState, ErrorBox, PageHeader, PageLoader } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { floorName } from "../lib/floors.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { deviceIcon, fmtNum, fmtPower, stateTone } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";

// Таблиця пристроїв з фільтрами; власник може додавати, редагувати й видаляти
export default function Devices() {
  const { user } = useAuth();
  const { home } = useHome();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [devices, setDevices] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState({ open: false, device: null });
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isOwner = user.role === ROLES.OWNER;
  const roomFilter = params.get("room") || "";

  const load = useCallback(async () => {
    try {
      const [d, r] = await Promise.all([
        api(`/api/homes/${home.home_id}/devices`),
        api(`/api/homes/${home.home_id}/rooms`),
      ]);
      setDevices(d);
      setRooms(r);
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (devices || []).filter((d) =>
      (!roomFilter || d.room_id === Number(roomFilter)) &&
      (!q || `${d.name} ${d.type_name} ${d.manufacturer} ${d.external_id}`.toLowerCase().includes(q)));
  }, [devices, roomFilter, query]);

  const remove = async () => {
    setDeleting(true);
    try {
      await api(`/api/devices/${toDelete.device_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Пристрій видалено" });
      load();
    } catch (e) {
      toast({ type: "error", title: "Помилка", text: e.message });
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  if (!devices && !error) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title="Пристрої"
        subtitle={`${devices?.length ?? 0} пристроїв у будинку «${home.name}»`}
        actions={isOwner && (
          <Button onClick={() => setModal({ open: true, device: null })} disabled={rooms.length === 0}>
            <Plus className="h-4 w-4" />Додати пристрій
          </Button>
        )}
      />
      <ErrorBox message={error} className="mb-4" />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="field pl-9" placeholder="Пошук за назвою, типом, виробником…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select className="field w-auto" value={roomFilter} onChange={(e) => setParams(e.target.value ? { room: e.target.value } : {})}>
            <option value="">Усі кімнати</option>
            {rooms.map((r) => <option key={r.room_id} value={r.room_id}>{r.name}{rooms.some((x) => x.floor !== rooms[0].floor) ? ` · ${floorName(r.floor)}` : ""}</option>)}
          </select>
        </div>

        {visible.length === 0 ? (
          <EmptyState icon={Boxes} title="Пристроїв не знайдено"
            text={devices.length === 0 ? (isOwner ? "Додайте перший пристрій кнопкою вгорі." : "Власник ще не надав вам доступу до пристроїв.") : "Змініть умови пошуку або фільтр."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <th className="table-th">Пристрій</th>
                  <th className="table-th">Кімната</th>
                  <th className="table-th">Стан</th>
                  <th className="table-th">Значення</th>
                  <th className="table-th">Потужність</th>
                  <th className="table-th">Протокол</th>
                  {isOwner && <th className="table-th text-right">Дії</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((d) => {
                  const Icon = deviceIcon(d.type_name, d.state);
                  return (
                    <tr key={d.device_id} className="hover:bg-slate-50/60">
                      <td className="table-td">
                        <Link to={`/app/devices/${d.device_id}`} className="flex items-center gap-3">
                          <span className="rounded-lg bg-slate-100 p-2 text-slate-600"><Icon className="h-4 w-4" /></span>
                          <span>
                            <span className="block font-medium text-slate-900 hover:text-brand-700">{d.name}</span>
                            <span className="text-xs text-slate-500">{d.type_name} · {d.manufacturer}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="table-td">{d.room_name}</td>
                      <td className="table-td"><Badge tone={stateTone(d.state)}>{d.state || "—"}</Badge></td>
                      <td className="table-td">{d.value !== null && d.value_unit ? `${fmtNum(d.value)} ${d.value_unit}` : "—"}</td>
                      <td className="table-td">{fmtPower(d.power_w)}</td>
                      <td className="table-td"><span className="text-xs text-slate-500">{d.protocol}</span></td>
                      {isOwner && (
                        <td className="table-td">
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost" title="Редагувати" onClick={() => setModal({ open: true, device: d })}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="danger-ghost" title="Видалити" onClick={() => setToDelete(d)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <DeviceFormModal
        open={modal.open}
        device={modal.device}
        homeId={home.home_id}
        rooms={rooms}
        onClose={() => setModal({ open: false, device: null })}
        onSaved={() => {
          toast({ type: "success", title: modal.device ? "Зміни збережено" : "Пристрій додано" });
          setModal({ open: false, device: null });
          load();
        }}
      />

      <ConfirmModal
        open={!!toDelete}
        title="Видалити пристрій?"
        text={`«${toDelete?.name}» і вся його телеметрія будуть видалені. Записи журналу залишаться.`}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
        loading={deleting}
      />
    </div>
  );
}
