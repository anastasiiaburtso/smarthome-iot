import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DoorOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { useToast } from "../components/Toast.jsx";
import { Button, Card, ConfirmModal, EmptyState, ErrorBox, Input, Modal, PageHeader, PageLoader } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useHome } from "../lib/home.jsx";

// CRUD кімнат будинку (лише власник)
export default function Rooms() {
  const { home } = useHome();
  const toast = useToast();
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(null); // { room_id?, name }
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try { setRooms(await api(`/api/homes/${home.home_id}/rooms`)); } catch (e) { setError(e.message); }
  }, [home.home_id]);

  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const base = `/api/homes/${home.home_id}/rooms`;
      if (edit.room_id) await api(`${base}/${edit.room_id}`, { method: "PUT", body: { name: edit.name } });
      else await api(base, { method: "POST", body: { name: edit.name } });
      toast({ type: "success", title: edit.room_id ? "Кімнату перейменовано" : "Кімнату додано" });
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
      await api(`/api/homes/${home.home_id}/rooms/${toDelete.room_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Кімнату видалено" });
      load();
    } catch (err) {
      toast({ type: "error", title: "Не вдалося видалити", text: err.message });
    } finally {
      setSaving(false);
      setToDelete(null);
    }
  };

  if (!rooms && !error) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title="Кімнати"
        subtitle={`Будинок «${home.name}»`}
        actions={<Button onClick={() => { setEdit({ name: "" }); setFormError(""); }}><Plus className="h-4 w-4" />Додати кімнату</Button>}
      />
      <ErrorBox message={error} />

      {rooms && rooms.length === 0 ? (
        <Card><EmptyState icon={DoorOpen} title="Кімнат ще немає" text="Створіть кімнату, щоб розміщувати в ній пристрої." /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(rooms || []).map((r) => (
            <Card key={r.room_id} className="flex items-center gap-4 p-4">
              <div className="rounded-xl bg-brand-50 p-3 text-brand-700"><DoorOpen className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-900">{r.name}</p>
                <Link to={`/app/devices?room=${r.room_id}`} className="text-sm text-slate-500 hover:text-brand-700">
                  Пристроїв: {r.device_count}
                </Link>
              </div>
              <Button size="icon" variant="ghost" title="Перейменувати" onClick={() => { setEdit({ ...r }); setFormError(""); }}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="danger-ghost" title="Видалити" onClick={() => setToDelete(r)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!edit}
        title={edit?.room_id ? "Перейменувати кімнату" : "Нова кімната"}
        onClose={() => setEdit(null)}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Скасувати</Button><Button type="submit" form="room-form" loading={saving}>Зберегти</Button></>}
      >
        <form id="room-form" onSubmit={save} className="space-y-3">
          <Input label="Назва" autoFocus required maxLength={40} value={edit?.name || ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <ErrorBox message={formError} />
        </form>
      </Modal>

      <ConfirmModal
        open={!!toDelete}
        title="Видалити кімнату?"
        text={`Кімнату «${toDelete?.name}» буде видалено. Кімнату з пристроями видалити не можна.`}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
        loading={saving}
      />
    </div>
  );
}
