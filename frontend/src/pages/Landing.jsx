import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, BarChart3, Bell, Building2, Cctv, CheckCircle2, Coins, DoorOpen, Droplets, Flame,
  Heart, Lightbulb, Lock, MousePointerClick, Plug, ShieldCheck, Sparkles, Thermometer, UserPlus, Users,
} from "lucide-react";
import DemoPhone from "../components/DemoPhone.jsx";
import { Logo } from "../components/Layout.jsx";
import { Button } from "../components/ui.jsx";
import { homePathFor, useAuth } from "../lib/auth.jsx";
import { ThemeToggle } from "../lib/theme.jsx";

// Чотири тематичні блоки переваг
const PILLARS = [
  {
    icon: Sparkles, label: "Зручність", title: "Увесь дім — в одному вікні",
    text: "Світло, клімат, замки та датчики кількох будинків. Плитки пристроїв, кімнати й швидке керування з будь-якого браузера.",
    points: ["Кілька будинків в одному акаунті", "Групування пристроїв за кімнатами", "Майстер створення будинку"],
  },
  {
    icon: Coins, label: "Економія", title: "Видно кожну кіловат-годину",
    text: "Система рахує енергію E = Σ P·Δt з телеметрії пристроїв і вартість за вашим тарифом.",
    points: ["Споживання за днями, кімнатами, пристроями", "Мінімум, максимум і середнє за період", "Графіки потужності кожного пристрою"],
  },
  {
    icon: ShieldCheck, label: "Безпека", title: "Режими «Вдома», «Немає вдома», «Охорона»",
    text: "Дим, чадний газ, протікання — тривога завжди. Рух і відкриття дверей — коли вдома нікого немає.",
    points: ["PIN-код для режиму «Охорона»", "Миттєві сповіщення в застосунку", "Повний журнал подій"],
  },
  {
    icon: Heart, label: "Турбота", title: "Доступ для всієї родини",
    text: "Власник вирішує, хто з членів сім’ї бачить і керує кожним пристроєм. Адміністратор стежить за платформою.",
    points: ["Права на окремі пристрої", "Ролі: власник, член сім’ї, адміністратор", "Блокування облікових записів"],
  },
];

const CATEGORIES = [
  { icon: Lightbulb, name: "Освітлення", text: "Увімкнення та яскравість" },
  { icon: Thermometer, name: "Клімат", text: "Термостати й температура" },
  { icon: Lock, name: "Замки", text: "Замкнути / відімкнути" },
  { icon: Cctv, name: "Камери", text: "Стан і живлення" },
  { icon: Plug, name: "Розетки", text: "Бойлер, техніка" },
  { icon: Flame, name: "Дим і CO", text: "Критичні тривоги" },
  { icon: Droplets, name: "Протікання", text: "Датчики води" },
  { icon: Activity, name: "Рух і двері", text: "Охоронні датчики" },
];

const STEPS = [
  { icon: UserPlus, title: "Зареєструйтеся", text: "Створіть акаунт власника та PIN-код для охорони." },
  { icon: Building2, title: "Створіть будинок", text: "Назва, адреса, тариф і кімнати — у майстрі з трьох кроків." },
  { icon: Plug, title: "Додайте пристрої", text: "Вкажіть ідентифікатор з наклейки пристрою — і керуйте." },
];

export default function Landing() {
  const { user } = useAuth();
  const startPath = user ? homePathFor(user) : "/register";

  return (
    <div className="min-h-screen bg-surface">
      {/* Навігація */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-surface/80 backdrop-blur-lg">
        <div className="flex items-center justify-between px-6 py-3 lg:px-10">
          <Logo subtitle={false} />
          <nav className="hidden items-center gap-6 text-sm text-slate-600 md:flex">
            <a href="#demo" className="hover:text-slate-900">Демо</a>
            <a href="#features" className="hover:text-slate-900">Можливості</a>
            <a href="#devices" className="hover:text-slate-900">Пристрої</a>
            <a href="#how" className="hover:text-slate-900">Як почати</a>
          </nav>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {user ? (
              <Link to={homePathFor(user)}><Button>Відкрити кабінет</Button></Link>
            ) : (
              <>
                <Link to="/login"><Button variant="ghost">Увійти</Button></Link>
                <Link to="/register" className="hidden sm:block"><Button>Почати</Button></Link>
              </>
            )}
          </div>
        </div>
        {/* Навігація на телефоні: рядок посилань під шапкою */}
        <nav className="flex justify-center gap-1 overflow-x-auto border-t border-slate-200/70 px-4 py-2 text-sm text-slate-600 [scrollbar-width:none] md:hidden">
          {[["#demo", "Демо"], ["#features", "Можливості"], ["#devices", "Пристрої"], ["#how", "Як почати"]].map(([href, label]) => (
            <a key={href} href={href} className="shrink-0 rounded-full px-3 py-1 hover:bg-slate-100 hover:text-slate-900">{label}</a>
          ))}
        </nav>
      </header>

      {/* Головний блок з живим демо */}
      <section id="demo" className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 right-0 h-[480px] w-[480px] rounded-full bg-brand-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-40 top-40 h-[360px] w-[360px] rounded-full bg-brand-300/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-start gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1fr_auto] lg:pt-14">
          <div className="lg:pt-10">
            <span className="hidden items-center gap-2 rounded-full border border-brand-200 bg-brand-50 sm:inline-flex px-3 py-1 text-xs font-medium text-brand-700">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> SmartHome IoT MS · вебзастосунок
            </span>
            <h1 className="text-4xl sm:mt-5 font-extrabold tracking-tight text-slate-900 sm:text-6xl">
              Розумний дім.<br />
              <span className="bg-gradient-to-r from-brand-600 to-brand-400 bg-clip-text text-transparent">Просто під контролем.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              Керуйте освітленням, кліматом і безпекою кількох будинків з будь-якого браузера.
              Режими охорони, миттєві тривоги, журнал подій та аналітика енергоспоживання.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={startPath}><Button size="lg">Почати безкоштовно <ArrowRight className="h-4 w-4" /></Button></Link>
              {!user && <Link to="/login"><Button size="lg" variant="secondary">Демо-вхід</Button></Link>}
            </div>
            <div className="mt-10 flex items-start gap-3 rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 p-4 lg:max-w-md">
              <MousePointerClick className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
              <p className="text-sm text-slate-700">
                <b className="font-semibold text-slate-900">Це не скріншот.</b> Телефон <span className="lg:hidden">нижче</span><span className="hidden lg:inline">праворуч</span> — живе демо:
                вмикайте світло, змінюйте температуру, ставте будинок на охорону й натисніть на датчик диму.
              </p>
            </div>
          </div>
          <DemoPhone />
        </div>
      </section>

      {/* Можливості */}
      <section id="features" className="border-t border-slate-200/70 bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Усе, що потрібно розумному дому</h2>
            <p className="mt-3 text-slate-600">Чотири речі, заради яких варто об’єднати пристрої в одну систему.</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {PILLARS.map(({ icon: Icon, label, title, text, points }) => (
              <div key={label} className="rounded-3xl border border-slate-200 bg-surface p-7">
                <div className="flex items-center gap-3">
                  <span className="rounded-2xl bg-brand-50 p-2.5 text-brand-700"><Icon className="h-5 w-5" /></span>
                  <span className="text-sm font-semibold uppercase tracking-wider text-brand-700">{label}</span>
                </div>
                <h3 className="mt-4 text-xl font-bold text-slate-900">{title}</h3>
                <p className="mt-2 text-slate-600">{text}</p>
                <ul className="mt-4 space-y-2">
                  {points.map((p) => (
                    <li key={p} className="flex items-center gap-2 text-sm text-slate-700">
                      <CheckCircle2 className="h-4 w-4 text-brand-600" />{p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Категорії пристроїв */}
      <section id="devices" className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Пристрої під одним дахом</h2>
              <p className="mt-3 max-w-xl text-slate-600">Wi-Fi, Zigbee та Z-Wave. Каталог типів поповнює адміністратор — без зміни коду.</p>
            </div>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
            {CATEGORIES.map(({ icon: Icon, name, text }) => (
              <div key={name} className="group rounded-3xl border border-slate-200 bg-surface p-5 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-glow">
                <span className="inline-flex rounded-2xl bg-slate-100 p-3 text-slate-700 transition group-hover:bg-brand-600 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-4 font-semibold text-slate-900">{name}</p>
                <p className="text-sm text-slate-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Як почати */}
      <section id="how" className="border-t border-slate-200/70 bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Три кроки до розумного дому</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="relative rounded-3xl border border-slate-200 bg-surface p-7">
                <span className="absolute right-6 top-5 text-5xl font-extrabold text-slate-100">0{i + 1}</span>
                <span className="relative inline-flex rounded-2xl bg-brand-600 p-3 text-white shadow-glow"><Icon className="h-5 w-5" /></span>
                <h3 className="relative mt-5 text-lg font-bold text-slate-900">{title}</h3>
                <p className="relative mt-1 text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Заклик до дії */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 px-8 py-14 text-center text-white dark:from-[#2e1065] dark:via-[#4c1d95] dark:to-[#7c3aed]">
            <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
            <h2 className="relative text-3xl font-bold sm:text-4xl">Готові спробувати?</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-white/85">
              Зареєструйтеся як власник або увійдіть з демо-акаунтом — дані та пристрої вже чекають.
            </p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link to={startPath}><Button size="lg" className="bg-white !text-[#6d28d9] hover:bg-white/90">Створити акаунт</Button></Link>
              {!user && <Link to="/login"><Button size="lg" variant="ghost" className="!text-white hover:bg-white/10">Демо-вхід <ArrowRight className="h-4 w-4" /></Button></Link>}
            </div>
            <div className="relative mt-8 flex flex-wrap justify-center gap-6 text-sm text-white/80">
              <span className="flex items-center gap-1.5"><Users className="h-4 w-4" />3 ролі доступу</span>
              <span className="flex items-center gap-1.5"><Bell className="h-4 w-4" />Миттєві тривоги</span>
              <span className="flex items-center gap-1.5"><BarChart3 className="h-4 w-4" />Енергоаналітика</span>
              <span className="flex items-center gap-1.5"><DoorOpen className="h-4 w-4" />Кілька будинків</span>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/70 px-6 py-8 text-center text-sm text-slate-500">
        © 2026 SmartHome IoT MS. Усі права захищено.
      </footer>
    </div>
  );
}
