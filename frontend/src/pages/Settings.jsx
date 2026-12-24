import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { useToast } from "../components/Toast.jsx";
import { Button, Card, ConfirmModal, ErrorBox, Input, PageHeader } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useHome } from "../lib/home.jsx";

// Налаштування будинку: назва, адреса, тариф, номер договору з охоронною компанією; видалення
export default function Settings() {
  const { home, updateHome, reload } = useHome();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setForm({
      name: home.name, address: home.address,
      tariff_uah_kwh: String(home.tariff_uah_kwh), security_account_no: home.security_account_no || "",
    });
    setError("");
  }, [home]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await api(`/api/homes/${home.home_id}`, {
        method: "PUT",
        body: {
          ...form,
          tariff_uah_kwh: Number(String(form.tariff_uah_kwh).replace(",", ".")),
          security_account_no: form.security_account_no.trim() || null,
        },
      });
      updateHome(updated);
      toast({ type: "success", title: "Налаштування збережено" });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await api(`/api/homes/${home.home_id}`, { method: "DELETE" });
      toast({ type: "success", title: "Будинок видалено" });
      await reload();
      navigate("/app", { replace: true });
    } catch (err) {
      toast({ type: "error", title: "Не вдалося видалити будинок", text: err.message });
    } finally {
      setDeleting(false);
      setConfirm(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Налаштування будинку" subtitle={home.name} />

      <Card className="p-6">
        <form onSubmit={save} className="space-y-4">
          <Input label="Назва" required maxLength={60} value={form.name || ""} onChange={set("name")} />
          <Input label="Адреса" required maxLength={200} value={form.address || ""} onChange={set("address")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Тариф, грн/кВт·год" inputMode="decimal" required value={form.tariff_uah_kwh || ""} onChange={set("tariff_uah_kwh")} />
            <Input label="№ договору з охоронною компанією" maxLength={30} value={form.security_account_no || ""} onChange={set("security_account_no")}
              hint="Необов’язково. Використовується в режимі «Охорона»" />
          </div>
          <ErrorBox message={error} />
          <div className="flex justify-end"><Button type="submit" loading={saving}>Зберегти</Button></div>
        </form>
      </Card>

      <Card className="border-rose-200 p-6">
        <h2 className="font-semibold text-rose-700">Небезпечна зона</h2>
        <p className="mt-1 text-sm text-slate-600">
          Видалити можна лише будинок без пристроїв, членів сім’ї та гостей. Журнал подій і сценарії будинку буде видалено.
        </p>
        <Button variant="danger" className="mt-4" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" />Видалити будинок</Button>
      </Card>

      <ConfirmModal open={confirm} title="Видалити будинок?" text={`Будинок «${home.name}» буде видалено без можливості відновлення.`}
        onConfirm={remove} onClose={() => setConfirm(false)} loading={deleting} />
    </div>
  );
}
