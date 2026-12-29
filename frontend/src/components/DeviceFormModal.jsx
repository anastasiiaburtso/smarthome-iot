import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { floorName } from "../lib/floors.js";
import { Button, ErrorBox, Input, Modal, Select } from "./ui.jsx";

// Форма додавання / редагування пристрою (FR-15: реєстрація за ідентифікатором)
export default function DeviceFormModal({ open, device, homeId, rooms, onClose, onSaved }) {
  const isEdit = !!device;
  const [types, setTypes] = useState([]);
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(device
      ? { name: device.name, room_id: device.room_id, manufacturer: device.manufacturer, protocol: device.protocol }
      : { name: "", room_id: rooms[0]?.room_id ?? "", type_id: "", external_id: "", manufacturer: "", protocol: "Wi-Fi" });
    if (!isEdit) api("/api/device-types").then(setTypes).catch((e) => setError(e.message));
  }, [open, device, rooms, isEdit]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { ...form, room_id: Number(form.room_id) };
      if (!body.manufacturer) body.manufacturer = "Невідомо";
      const saved = isEdit
        ? await api(`/api/devices/${device.device_id}`, { method: "PUT", body })
        : await api(`/api/homes/${homeId}/devices`, { method: "POST", body: { ...body, type_id: Number(form.type_id) } });
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const sensors = types.filter((t) => t.category === "датчик");
  const actuators = types.filter((t) => t.category !== "датчик");

  return (
    <Modal
      open={open}
      title={isEdit ? "Редагувати пристрій" : "Додати пристрій"}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Скасувати</Button><Button type="submit" form="device-form" loading={saving}>Зберегти</Button></>}
    >
      <form id="device-form" onSubmit={submit} className="space-y-4">
        <Input label="Назва" required maxLength={60} value={form.name || ""} onChange={set("name")} placeholder="Напр.: Світло у вітальні" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Кімната" required value={form.room_id ?? ""} onChange={set("room_id")}>
            {rooms.map((r) => <option key={r.room_id} value={r.room_id}>{r.name}{rooms.some((x) => x.floor !== rooms[0].floor) ? ` · ${floorName(r.floor)}` : ""}</option>)}
          </Select>
          {!isEdit && (
            <Select label="Тип" required value={form.type_id ?? ""} onChange={set("type_id")}>
              <option value="" disabled>Оберіть тип…</option>
              <optgroup label="Виконавчі пристрої">
                {actuators.map((t) => <option key={t.type_id} value={t.type_id}>{t.name}</option>)}
              </optgroup>
              <optgroup label="Датчики">
                {sensors.map((t) => <option key={t.type_id} value={t.type_id}>{t.name}</option>)}
              </optgroup>
            </Select>
          )}
        </div>
        {!isEdit && (
          <Input label="Ідентифікатор пристрою" required minLength={3} maxLength={64} value={form.external_id || ""} onChange={set("external_id")}
            placeholder="Напр.: HUE-LR-002" hint="Серійний номер або код з наклейки / QR-коду пристрою" />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Виробник" maxLength={60} value={form.manufacturer || ""} onChange={set("manufacturer")} placeholder="Напр.: Philips Hue" />
          <Select label="Протокол" value={form.protocol || "Wi-Fi"} onChange={set("protocol")}>
            <option>Wi-Fi</option><option>Zigbee</option><option>Z-Wave</option>
          </Select>
        </div>
        <ErrorBox message={error} />
      </form>
    </Modal>
  );
}
