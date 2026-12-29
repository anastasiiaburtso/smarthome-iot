import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3, Bell, Boxes, DoorOpen, Home, LayoutGrid, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, ScrollText,
  Settings, ShieldCheck, Users, Workflow, X,
} from "lucide-react";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { HomeProvider, useHome } from "../lib/home.jsx";
import { ThemeToggle } from "../lib/theme.jsx";
import AlarmCenter from "./AlarmCenter.jsx";
import GuestBanner from "./GuestBanner.jsx";
import { EmptyState, ErrorBox, PageLoader } from "./ui.jsx";

// Пункти меню; roles — хто бачить пункт (якщо не вказано — усі)
const NAV = [
  { to: "/app", label: "Головна", icon: LayoutGrid, end: true },
  { to: "/app/rooms", label: "Кімнати", icon: DoorOpen, roles: [ROLES.OWNER] },
  { to: "/app/devices", label: "Пристрої", icon: Boxes },
  { to: "/app/scenarios", label: "Автоматизація", icon: Workflow, roles: [ROLES.OWNER, ROLES.FAMILY] },
  { to: "/app/energy", label: "Енергія", icon: BarChart3, roles: [ROLES.OWNER, ROLES.FAMILY] },
  { to: "/app/events", label: "Журнал подій", icon: ScrollText, roles: [ROLES.OWNER, ROLES.FAMILY] },
  { to: "/app/access", label: "Доступ", icon: Users, roles: [ROLES.OWNER] },
  { to: "/app/settings", label: "Налаштування", icon: Settings, roles: [ROLES.OWNER] },
];

export function Logo({ className = "", subtitle = true, compact = false }) {
  return (
    <Link to="/" className={`flex items-center gap-2.5 ${className}`} title="SmartHome">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-glow">
        <Home className="h-5 w-5" />
      </span>
      <span className={`leading-tight ${compact ? "hidden" : ""}`}>
        <span className="block font-bold tracking-tight text-slate-900">SmartHome</span>
        {subtitle && <span className="block text-[11px] text-slate-500">IoT Management System</span>}
      </span>
    </Link>
  );
}

export function initials(user) {
  return `${user?.first_name?.[0] || ""}${user?.last_name?.[0] || ""}`.toUpperCase();
}

function Sidebar({ onNavigate, compact = false }) {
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
          title={compact ? label : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl py-2.5 text-sm font-medium transition ${compact ? "justify-center px-0" : "px-3"} ${isActive ? "bg-brand-600 text-white shadow-glow" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          {!compact && label}
        </NavLink>
      ))}
    </nav>
  );
}

// Невелика картка внизу бічної панелі: поточний режим будинку
function ModeCard({ compact = false }) {
  const { home } = useHome();
  if (!home) return null;
  const tone = home.mode === "Охорона" ? "text-rose-600" : home.mode === "Немає вдома" ? "text-amber-600" : "text-emerald-600";
  if (compact) {
    return (
      <div title={`${home.name} · режим: ${home.mode}`} className="flex justify-center rounded-2xl border border-slate-200 bg-slate-50 py-3">
        <ShieldCheck className={`h-5 w-5 ${tone}`} />
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className={`h-5 w-5 ${tone}`} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-900">{home.name}</p>
          <p className={`text-xs ${tone}`}>Режим: {home.mode}</p>
        </div>
      </div>
    </div>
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
        <Link to="/app/new-home" title="Додати будинок" className="rounded-xl border border-slate-200 bg-surface p-2 text-slate-600 hover:bg-slate-100">
          <Plus className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <ThemeToggle />
      {user.role !== ROLES.GUEST && (
        <Link to="/app/events?event_type=інцидент" title="Тривоги" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          <Bell className="h-5 w-5" />
        </Link>
      )}
      <div className="ml-1 hidden items-center gap-2.5 sm:flex">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">{initials(user)}</span>
        <div className="leading-tight">
          <p className="text-sm font-medium text-slate-900">{user.first_name} {user.last_name}</p>
          <p className="text-xs text-slate-500">{user.role}</p>
        </div>
      </div>
      <button onClick={logout} title="Вийти" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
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
        text={user.role === ROLES.GUEST ? "Термін гостьового доступу закінчився або власник його деактивував. Попросіть власника активувати доступ знову." : "Ваш доступ ще не налаштовано. Зверніться до власника будинку."} />
    );
  }
  if (!home && !onWizard) return <PageLoader />;
  return <Outlet />;
}

const COLLAPSE_KEY = "smarthome_sidebar_collapsed";

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  // Згорнута бічна панель (лише іконки); стан запам'ятовується
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0"); } catch { /* ignore */ }
  }, [collapsed]);
  return (
    <HomeProvider>
      <div className="min-h-screen lg:flex">
        {/* Бічна панель (комп'ютер) */}
        <aside className={`hidden shrink-0 border-r border-slate-200 bg-surface transition-[width] duration-200 lg:block ${collapsed ? "w-[76px]" : "w-64"}`}>
          <div className={`sticky top-0 flex h-screen flex-col gap-8 ${collapsed ? "px-3 py-5" : "p-5"}`}>
            <Logo className={collapsed ? "justify-center" : "px-1"} compact={collapsed} />
            <Sidebar compact={collapsed} />
            <div className="mt-auto">
              <ModeCard compact={collapsed} />
            </div>
          </div>
        </aside>

        {/* Мобільне меню */}
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <div className="absolute inset-y-0 left-0 flex w-72 animate-slide-in flex-col gap-6 bg-surface p-5 shadow-xl">
              <div className="flex items-center justify-between">
                <Logo />
                <button onClick={() => setOpen(false)} className="p-1 text-slate-500"><X className="h-5 w-5" /></button>
              </div>
              <Sidebar onNavigate={() => setOpen(false)} />
              <div className="mt-auto"><ModeCard /></div>
            </div>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-surface/80 px-4 py-3 backdrop-blur-lg sm:px-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setOpen(true)} className="rounded-xl p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Меню">
                <Menu className="h-5 w-5" />
              </button>
              <button onClick={() => setCollapsed((c) => !c)} className="hidden rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:block"
                title={collapsed ? "Розгорнути панель" : "Згорнути панель"} aria-label="Згорнути або розгорнути бічну панель">
                {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
              </button>
              <HomeSwitcher />
            </div>
            <UserMenu />
          </header>
          <AlarmCenter />
          <GuestBanner />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
            <AppContent />
          </main>
        </div>
      </div>
    </HomeProvider>
  );
}
