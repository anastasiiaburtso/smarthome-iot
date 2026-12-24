import { useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3, Boxes, Home, LayoutDashboard, LogOut, Menu, Plus, ScrollText, Settings, X,
} from "lucide-react";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { HomeProvider, useHome } from "../lib/home.jsx";
import IncidentWatcher from "./IncidentWatcher.jsx";
import { Badge, EmptyState, ErrorBox, PageLoader } from "./ui.jsx";

// Пункти меню; roles — хто бачить пункт (якщо не вказано — усі)
const NAV = [
  { to: "/app", label: "Дашборд", icon: LayoutDashboard, end: true },
  { to: "/app/rooms", label: "Кімнати", icon: Home, roles: [ROLES.OWNER] },
  { to: "/app/devices", label: "Пристрої", icon: Boxes },
  { to: "/app/energy", label: "Енергоспоживання", icon: BarChart3, roles: [ROLES.OWNER, ROLES.FAMILY] },
  { to: "/app/events", label: "Журнал подій", icon: ScrollText, roles: [ROLES.OWNER, ROLES.FAMILY] },
  { to: "/app/settings", label: "Налаштування", icon: Settings, roles: [ROLES.OWNER] },
];

export function Logo({ className = "" }) {
  return (
    <Link to="/" className={`flex items-center gap-2 ${className}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
        <Home className="h-4 w-4" />
      </span>
      <span className="font-semibold tracking-tight text-slate-900">SmartHome <span className="text-brand-700">IoT</span></span>
    </Link>
  );
}

function Sidebar({ onNavigate }) {
  const { user } = useAuth();
  const items = NAV.filter((n) => !n.roles || n.roles.includes(user.role));
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
        >
          <Icon className="h-4 w-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function HomeSwitcher() {
  const { user } = useAuth();
  const { homes, homeId, selectHome } = useHome();
  if (homes.length === 0) return null;
  return (
    <div className="flex items-center gap-2">
      <select
        value={homeId ?? ""}
        onChange={(e) => selectHome(Number(e.target.value))}
        className="field w-auto max-w-[200px] py-1.5 font-medium"
        aria-label="Будинок"
        disabled={homes.length < 2}
      >
        {homes.map((h) => <option key={h.home_id} value={h.home_id}>{h.name}</option>)}
      </select>
      {user.role === ROLES.OWNER && (
        <Link to="/app/new-home" title="Додати будинок" className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 shadow-sm hover:bg-slate-50">
          <Plus className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium leading-tight text-slate-900">{user.first_name} {user.last_name}</p>
        <Badge tone="teal" className="mt-0.5">{user.role}</Badge>
      </div>
      <button onClick={logout} title="Вийти" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800">
        <LogOut className="h-5 w-5" />
      </button>
    </div>
  );
}

// Вміст після завантаження будинків: перенаправлення на майстер, якщо будинку ще немає
function AppContent() {
  const { user } = useAuth();
  const { homes, home, loading, error } = useHome();
  const location = useLocation();
  const onWizard = location.pathname === "/app/new-home";

  if (loading) return <PageLoader />;
  if (error) return <ErrorBox message={error} />;
  if (homes.length === 0 && !onWizard) {
    if (user.role === ROLES.OWNER) return <Navigate to="/app/new-home" replace />;
    return (
      <EmptyState icon={Home} title="Немає доступного будинку"
        text="Ваш доступ ще не налаштовано або термін дії завершився. Зверніться до власника будинку." />
    );
  }
  if (!home && !onWizard) return <PageLoader />;
  return <Outlet />;
}

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  return (
    <HomeProvider>
      <IncidentWatcher />
      <div className="min-h-screen lg:flex">
        {/* Бічна панель (комп'ютер) */}
        <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
          <div className="sticky top-0 flex h-screen flex-col gap-6 p-4">
            <Logo className="px-2 pt-1" />
            <Sidebar />
            <p className="mt-auto px-2 text-xs text-slate-400">Курсова робота · ОІ-32 · 2026</p>
          </div>
        </aside>

        {/* Мобільне меню */}
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-64 animate-slide-in bg-white p-4 shadow-xl">
              <div className="mb-6 flex items-center justify-between">
                <Logo />
                <button onClick={() => setOpen(false)} className="p-1 text-slate-500"><X className="h-5 w-5" /></button>
              </div>
              <Sidebar onNavigate={() => setOpen(false)} />
            </div>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Меню">
                <Menu className="h-5 w-5" />
              </button>
              <HomeSwitcher />
            </div>
            <UserMenu />
          </header>
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
            <AppContent />
          </main>
        </div>
      </div>
    </HomeProvider>
  );
}
