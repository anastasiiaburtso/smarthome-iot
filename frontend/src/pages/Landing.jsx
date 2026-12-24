import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, BarChart3, Bell, Boxes, ShieldCheck, Users,
} from "lucide-react";
import { Logo } from "../components/Layout.jsx";
import { Button } from "../components/ui.jsx";
import { homePathFor, useAuth } from "../lib/auth.jsx";

const FEATURES = [
  { icon: Boxes, title: "Єдина точка керування", text: "Освітлення, клімат, замки й датчики всього будинку — в одному інтерфейсі." },
  { icon: ShieldCheck, title: "Режими та охорона", text: "«Вдома», «Немає вдома», «Охорона» з підтвердженням PIN-кодом власника." },
  { icon: Bell, title: "Реакція на події", text: "Дим, газ, протікання чи рух у режимі охорони — миттєве сповіщення і запис у журнал." },
  { icon: BarChart3, title: "Енергоаналітика", text: "Споживання E = Σ P·Δt, вартість за тарифом, розподіл за днями, кімнатами й пристроями." },
  { icon: Users, title: "Ролі та права", text: "Власник, члени сім’ї з доступом до окремих пристроїв, адміністратор платформи." },
  { icon: Activity, title: "IoT-симулятор", text: "Віртуальні пристрої генерують телеметрію — систему можна перевірити без реального заліза." },
];

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          {user ? (
            <Link to={homePathFor(user)}><Button>Відкрити кабінет</Button></Link>
          ) : (
            <>
              <Link to="/login"><Button variant="ghost">Увійти</Button></Link>
              <Link to="/register"><Button>Реєстрація</Button></Link>
            </>
          )}
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-50 via-white to-white" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-10 lg:grid-cols-2 lg:pt-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-100 px-3 py-1 text-xs font-medium text-brand-800">
              SmartHome IoT MS · вебзастосунок
            </span>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Розумний будинок під контролем — з будь-якого браузера
            </h1>
            <p className="mt-4 max-w-xl text-lg text-slate-600">
              Веборієнтована система управління розумним будинком з елементами IoT: пристрої, режими безпеки,
              журнал подій і аналітика енергоспоживання для кількох будинків.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={user ? homePathFor(user) : "/register"}>
                <Button size="lg">Почати роботу <ArrowRight className="h-4 w-4" /></Button>
              </Link>
              {!user && <Link to="/login"><Button size="lg" variant="secondary">Демо-вхід</Button></Link>}
            </div>
          </div>

          {/* Декоративний макет дашборда */}
          <div className="relative">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-semibold text-slate-900">Квартира</p>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Вдома</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["Люстра", "увімкнено", "bg-brand-100 text-brand-700"],
                  ["Термостат", "21,5 °C", "bg-amber-100 text-amber-700"],
                  ["Вхідний замок", "замкнено", "bg-sky-100 text-sky-700"],
                  ["Датчик диму", "норма", "bg-emerald-100 text-emerald-700"],
                ].map(([n, s, c]) => (
                  <div key={n} className="rounded-xl border border-slate-100 p-3">
                    <p className="text-sm font-medium text-slate-800">{n}</p>
                    <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{s}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex h-24 items-end gap-1.5">
                {[40, 65, 50, 80, 55, 90, 70].map((h, i) => (
                  <div key={i} className="flex-1 rounded-t bg-brand-500/80" style={{ height: `${h}%` }} />
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">Енергоспоживання за тиждень</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border border-slate-200 p-5">
              <div className="mb-3 inline-flex rounded-lg bg-brand-50 p-2 text-brand-700"><Icon className="h-5 w-5" /></div>
              <p className="font-semibold text-slate-900">{title}</p>
              <p className="mt-1 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-100 py-6 text-center text-sm text-slate-500">
        Курсова робота з дисципліни «Вебтехнології та розробка вебзастосувань» · НУ «Львівська політехніка», 2026
      </footer>
    </div>
  );
}
