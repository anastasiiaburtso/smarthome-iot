import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Logo } from "../components/Layout.jsx";
import { Button, Card, ErrorBox, Input, PasswordInput } from "../components/ui.jsx";
import { homePathFor, useAuth } from "../lib/auth.jsx";
import { ThemeToggle } from "../lib/theme.jsx";

// Демо-акаунти з seed.py — для швидкого входу під час демонстрації
const DEMO = [
  { label: "Власник", email: "owner@demo.ua", password: "demo12345" },
  { label: "Член сім’ї", email: "family@demo.ua", password: "demo12345" },
  { label: "Гість", email: "guest@demo.ua", password: "demo12345" },
  { label: "Адмін", email: "admin@smarthome.ua", password: "admin12345" },
];

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-start bg-gradient-to-b from-brand-50 to-slate-50 px-4 pb-10 pt-[9vh] sm:justify-center sm:py-10">
      <ThemeToggle className="absolute right-4 top-4" />
      <Logo className="mb-6" />
      <Card className="w-full max-w-md rounded-3xl p-6 sm:p-8">
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </Card>
      {footer && <div className="mt-4 text-sm text-slate-600">{footer}</div>}
    </div>
  );
}

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to={homePathFor(user)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const me = await login(email.trim(), password);
      navigate(homePathFor(me), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Вхід до системи"
      subtitle="Увійдіть, щоб керувати своїм будинком"
      footer={<>Немає облікового запису? <Link to="/register" className="font-medium text-brand-700 hover:underline">Зареєструватися</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <Input label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
        <PasswordInput label="Пароль" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <ErrorBox message={error} />
        <Button type="submit" className="w-full" loading={loading}>Увійти</Button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Демо-доступ</p>
        <div className="flex flex-wrap gap-2">
          {DEMO.map((d) => (
            <Button key={d.email} type="button" size="sm" variant="secondary"
              onClick={() => { setEmail(d.email); setPassword(d.password); setError(""); }}>
              {d.label}
            </Button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
