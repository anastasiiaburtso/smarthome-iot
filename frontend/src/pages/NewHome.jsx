import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Plus, X } from "lucide-react";
import { useToast } from "../components/Toast.jsx";
import { Button, Card, ErrorBox, Input, PageHeader } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useHome } from "../lib/home.jsx";

const SUGGESTED = ["Вітальня", "Кухня", "Спальня", "Ванна", "Передпокій", "Дитяча", "Кабінет", "Балкон"];
const STEPS = ["Будинок", "Кімнати", "Підтвердження"];

// Майстер створення будинку: 3 кроки, у кінці — POST /api/homes з переліком кімнат
export default function NewHome() {
  const { homes, reload, selectHome } = useHome();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ name: "", address: "", tariff_uah_kwh: "4.32" });
  const [rooms, setRooms] = useState(["Вітальня", "Кухня", "Спальня"]);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const toggleRoom = (r) => setRooms(rooms.includes(r) ? rooms.filter((x) => x !== r) : [...rooms, r]);
  const addCustom = () => {
    const name = custom.trim();
    if (name && !rooms.some((r) => r.toLowerCase() === name.toLowerCase())) setRooms([...rooms, name]);
    setCustom("");
  };

  const next = () => {
    setError("");
    if (step === 0) {
      if (!form.name.trim() || !form.address.trim()) return setError("Вкажіть назву та адресу");
      const t = Number(String(form.tariff_uah_kwh).replace(",", "."));
      if (!(t > 0 && t <= 100)) return setError("Тариф має бути числом від 0 до 100");
    }
    if (step === 1 && rooms.length === 0) return setError("Додайте хоча б одну кімнату");
    setStep(step + 1);
  };

  const create = async () => {
    setLoading(true);
    setError("");
    try {
      const home = await api("/api/homes", {
        method: "POST",
        body: { ...form, tariff_uah_kwh: Number(String(form.tariff_uah_kwh).replace(",", ".")), rooms },
      });
      await reload();
      selectHome(home.home_id);
      toast({ type: "success", title: "Будинок створено", text: "Тепер додайте пристрої" });
      navigate("/app/devices", { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={homes.length ? "Новий будинок" : "Ласкаво просимо! Створімо ваш перший будинок"}
        subtitle="Три кроки — і можна додавати пристрої"
      />

      <ol className="mb-6 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${i < step ? "bg-brand-600 text-white" : i === step ? "bg-brand-100 text-brand-800 ring-2 ring-brand-600" : "bg-slate-200 text-slate-500"}`}>
              {i < step ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <span className={`text-sm ${i === step ? "font-medium text-slate-900" : "text-slate-500"}`}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-slate-200" />}
          </li>
        ))}
      </ol>

      <Card className="p-6">
        {step === 0 && (
          <div className="space-y-4">
            <Input label="Назва" placeholder="Напр.: Квартира" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Адреса" placeholder="Місто, вулиця, будинок" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Input label="Тариф на електроенергію, грн/кВт·год" inputMode="decimal" value={form.tariff_uah_kwh}
              onChange={(e) => setForm({ ...form, tariff_uah_kwh: e.target.value })} hint="Використовується для розрахунку вартості споживання" />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Оберіть кімнати або додайте власні:</p>
            <div className="flex flex-wrap gap-2">
              {[...new Set([...SUGGESTED, ...rooms])].map((r) => {
                const on = rooms.includes(r);
                return (
                  <button key={r} type="button" onClick={() => toggleRoom(r)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${on ? "border-brand-600 bg-brand-50 text-brand-800" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`}>
                    {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {r}
                  </button>
                );
              })}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); addCustom(); }} className="flex gap-2">
              <input className="field" placeholder="Своя кімната" value={custom} maxLength={40} onChange={(e) => setCustom(e.target.value)} />
              <Button type="submit" variant="secondary">Додати</Button>
            </form>
          </div>
        )}

        {step === 2 && (
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Назва</dt><dd className="font-medium">{form.name}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Адреса</dt><dd className="text-right font-medium">{form.address}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Тариф</dt><dd className="font-medium">{form.tariff_uah_kwh} грн/кВт·год</dd></div>
            <div>
              <dt className="mb-2 text-slate-500">Кімнати ({rooms.length})</dt>
              <dd className="flex flex-wrap gap-2">
                {rooms.map((r) => (
                  <span key={r} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs">
                    {r}
                    <button onClick={() => toggleRoom(r)} className="text-slate-400 hover:text-rose-600" aria-label={`Прибрати ${r}`}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        )}

        <ErrorBox message={error} className="mt-4" />

        <div className="mt-6 flex justify-between">
          <Button variant="ghost" onClick={() => (step === 0 ? navigate(-1) : setStep(step - 1))} disabled={step === 0 && homes.length === 0}>
            Назад
          </Button>
          {step < 2 ? <Button onClick={next}>Далі</Button> : <Button onClick={create} loading={loading}>Створити будинок</Button>}
        </div>
      </Card>
    </div>
  );
}
