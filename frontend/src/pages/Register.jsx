import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button, ErrorBox, Input } from "../components/ui.jsx";
import { homePathFor, useAuth } from "../lib/auth.jsx";
import { AuthShell } from "./Login.jsx";

// Реєстрація власника будинку (POST /api/auth/register)
export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "+380", password: "", password2: "", pin: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to={homePathFor(user)} replace />;

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    // Перевірки на клієнті; ті самі обмеження повторно перевіряє сервер
    if (form.password.length < 8) return setError("Пароль має містити щонайменше 8 символів");
    if (form.password !== form.password2) return setError("Паролі не збігаються");
    if (!/^\d{4,6}$/.test(form.pin)) return setError("PIN-код — від 4 до 6 цифр");
    setLoading(true);
    try {
      const { password2, ...data } = form;
      const me = await register({ ...data, email: data.email.trim() });
      navigate(homePathFor(me), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Реєстрація власника"
      subtitle="Після реєстрації ви створите свій перший будинок"
      footer={<>Уже маєте обліковий запис? <Link to="/login" className="font-medium text-brand-700 hover:underline">Увійти</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Ім’я" required value={form.first_name} onChange={set("first_name")} />
          <Input label="Прізвище" required value={form.last_name} onChange={set("last_name")} />
        </div>
        <Input label="Email" type="email" required autoComplete="username" value={form.email} onChange={set("email")} />
        <Input label="Телефон" required value={form.phone} onChange={set("phone")} hint="Формат: +380XXXXXXXXX" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Пароль" type="password" required autoComplete="new-password" value={form.password} onChange={set("password")} />
          <Input label="Повтор пароля" type="password" required autoComplete="new-password" value={form.password2} onChange={set("password2")} />
        </div>
        <Input label="PIN-код охорони" type="password" inputMode="numeric" required maxLength={6} value={form.pin}
          onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })}
          hint="4–6 цифр. Потрібен для вмикання та вимикання режиму «Охорона»" />
        <ErrorBox message={error} />
        <Button type="submit" className="w-full" loading={loading}>Зареєструватися</Button>
      </form>
    </AuthShell>
  );
}
