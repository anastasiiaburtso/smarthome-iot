import {
  Bath, BedDouble, Boxes, CookingPot, DoorOpen, Home, Lightbulb, Sofa, Thermometer, TriangleAlert,
} from "lucide-react";
import { deviceIcon, fmtNum, isOn } from "../lib/format.js";

// Іконка кімнати за назвою; для інших назв — будиночок
function roomIcon(name = "") {
  const n = name.toLowerCase();
  if (n.includes("вітал") || n.includes("гостин")) return Sofa;
  if (n.includes("кух")) return CookingPot;
  if (n.includes("спал") || n.includes("дитяч")) return BedDouble;
  if (n.includes("ван") || n.includes("туал")) return Bath;
  if (n.includes("передпок") || n.includes("коридор") || n.includes("хол")) return DoorOpen;
  return Home;
}

const roomInfo = (r) => ({
  alarm: r.list.some((d) => d.state === "спрацював"),
  lights: r.list.some((d) => d.type_name === "освітлення" && isOn(d)),
  temp: r.list.find((d) => d.type_name === "термостат" && d.value !== null)?.value ?? null,
  on: r.list.filter(isOn).length,
});

function stateClass(d) {
  if (d.state === "спрацював") return "bg-rose-100 text-rose-700";
  if (!d.is_online) return "bg-slate-100 text-slate-400";
  if (isOn(d)) return d.type_name === "освітлення" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700";
  if (d.state === "замкнено" || d.state === "норма") return "bg-emerald-50 text-emerald-600";
  return "bg-slate-100 text-slate-500";
}

const PLANE_W = 440; // ширина плану до повороту, px

/**
 * Ізометричний план будинку: власна графіка на CSS 3D (без фото, моделей і бібліотек).
 * Кімнати — «підлога» з перегородками; над кожною — табличка, що завжди дивиться на користувача.
 * Світло → тепла підлога; тривога → червона підлога з хвилями; вибір → табличка піднімається.
 */
export default function HousePlan({ rooms, selected, onSelect, title }) {
  const n = rooms.length;
  const cols = n <= 2 ? n || 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const rowH = Math.round((PLANE_W / cols) * (cols === 2 ? 0.78 : 0.95));
  const spanOf = (i) => (n % cols && i === n - 1 ? cols - (n % cols) + 1 : 1);
  const current = rooms.find((r) => r.id === selected) || null;
  const totals = rooms.reduce((s, r) => {
    const info = roomInfo(r);
    return { on: s.on + info.on, all: s.all + r.list.length, alarms: s.alarms + r.list.filter((d) => d.state === "спрацював").length };
  }, { on: 0, all: 0, alarms: 0 });

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">План будинку</p>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        </div>
        <button onClick={() => onSelect(null)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${selected === null ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
          <Boxes className="h-4 w-4" />Усі кімнати
        </button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Сцена */}
        <div className="iso-stage relative flex h-[290px] items-center justify-center overflow-hidden sm:h-[380px]">
          <div className="pointer-events-none absolute inset-x-10 bottom-6 h-24 rounded-full bg-brand-500/15 blur-3xl" />
          <div className="origin-center scale-[.7] sm:scale-90 xl:scale-100">
            <div className="iso-plane relative" style={{ width: PLANE_W }}>
              {/* Зовнішні стіни та товщина фундаменту */}
              <div className="iso-wall-back pointer-events-none absolute inset-x-0 top-0 h-[58px] rounded-t-md bg-gradient-to-b from-[#a78bfa] to-[#7c3aed] opacity-90" />
              <div className="iso-wall-left pointer-events-none absolute inset-y-0 left-0 w-[58px] rounded-l-md bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6]" />
              <div className="iso-slab-front pointer-events-none absolute inset-x-0 bottom-0 h-[16px] bg-[#5b21b6]" />
              <div className="iso-slab-right pointer-events-none absolute inset-y-0 right-0 w-[16px] bg-[#4c1d95]" />

              <div className="grid border-2 border-[#7c3aed] bg-[#7c3aed]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap: 3 }}>
                {rooms.map((r, i) => {
                  const Icon = roomIcon(r.name);
                  const info = roomInfo(r);
                  const active = selected === r.id;
                  const dim = selected !== null && !active;
                  return (
                    <button key={r.id} onClick={() => onSelect(active ? null : r.id)} aria-pressed={active} aria-label={r.name}
                      className="iso-room group relative text-left focus:outline-none" style={{ gridColumn: `span ${spanOf(i)}`, height: rowH }}>
                      {/* Підлога */}
                      <span className={`iso-floor absolute inset-0 ${
                        info.alarm ? "bg-rose-200 dark:bg-[#4c1d2b]"
                          : active ? "bg-[#ede9fe] dark:bg-[#3b2a63]"
                            : info.lights ? "bg-[#fef3c7] dark:bg-[#3a2f1c]" : "bg-[#faf9ff] dark:bg-[#1e1a2e]"
                      } ${dim ? "opacity-50" : ""} group-hover:brightness-[.97]`}>
                        {/* Плитка підлоги */}
                        <span className="absolute inset-0 opacity-[.35] [background-image:linear-gradient(rgba(124,58,237,.18)_1px,transparent_1px),linear-gradient(90deg,rgba(124,58,237,.18)_1px,transparent_1px)] [background-size:22px_22px]" />
                      </span>
                      {/* Перегородки */}
                      <span className="iso-wall-back pointer-events-none absolute inset-x-0 top-0 h-[14px] bg-[#c4b5fd]/70" />
                      <span className="iso-wall-left pointer-events-none absolute inset-y-0 left-0 w-[14px] bg-[#a78bfa]/70" />
                      {/* Тепле світло */}
                      {info.lights && !info.alarm && (
                        <span className="iso-glow pointer-events-none absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300/60 blur-xl" />
                      )}
                      {/* Хвилі тривоги */}
                      {info.alarm && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <span className="iso-ring iso-ripple absolute h-32 w-32 rounded-full border-4 border-rose-500" />
                        </span>
                      )}
                      {/* Табличка, що «дивиться» на користувача */}
                      <span className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
                        <span className="iso-pin absolute flex -translate-x-1/2 -translate-y-full flex-col items-center">
                          <span className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[13px] font-semibold shadow-lg ring-1 ${
                            info.alarm ? "bg-rose-600 text-white ring-rose-700"
                              : active ? "bg-brand-600 text-white ring-brand-700" : "bg-surface text-slate-900 ring-slate-200"}`}>
                            {info.alarm ? <TriangleAlert className="h-4 w-4" /> : <Icon className={`h-4 w-4 ${active ? "" : "text-brand-600"}`} />}
                            {r.name}
                            {info.lights && !info.alarm && <Lightbulb className={`h-3.5 w-3.5 ${active ? "text-amber-200" : "text-amber-500"}`} />}
                            {info.temp !== null && <span className={`text-xs font-medium ${info.alarm || active ? "text-white/80" : "text-slate-500"}`}>{fmtNum(info.temp)}°</span>}
                          </span>
                          <span className={`h-3 w-0.5 ${info.alarm ? "bg-rose-600" : active ? "bg-brand-600" : "bg-slate-300"}`} />
                          <span className={`h-1.5 w-1.5 rounded-full ${info.alarm ? "bg-rose-600" : active ? "bg-brand-600" : "bg-slate-400"}`} />
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <p className="pointer-events-none absolute bottom-3 left-0 right-0 text-center text-xs text-slate-400">
            Натисніть кімнату на плані, щоб побачити її пристрої
          </p>
        </div>

        {/* Інформація про вибрану кімнату / весь будинок */}
        <aside className="border-t border-slate-100 p-5 lg:border-l lg:border-t-0">
          {current ? (() => {
            const info = roomInfo(current);
            const Icon = roomIcon(current.name);
            return (
              <>
                <div className="flex items-center gap-3">
                  <span className={`rounded-xl p-2.5 ${info.alarm ? "bg-rose-500 text-white" : "bg-brand-600 text-white"}`}><Icon className="h-5 w-5" /></span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{current.name}</p>
                    <p className="text-xs text-slate-500">
                      {info.on} з {current.list.length} увімкнено{info.temp !== null ? ` · ${fmtNum(info.temp)}°` : ""}
                    </p>
                  </div>
                </div>
                <ul className="mt-4 space-y-1.5">
                  {current.list.map((d) => {
                    const DIcon = deviceIcon(d.type_name, d.state);
                    return (
                      <li key={d.device_id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <DIcon className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="min-w-0 flex-1 truncate text-slate-700">{d.name}</span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${stateClass(d)}`}>{d.is_online ? d.state || "—" : "офлайн"}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-xs text-slate-400">Плитки нижче показують лише цю кімнату</p>
              </>
            );
          })() : (
            <>
              <p className="font-semibold text-slate-900">Увесь будинок</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-lg font-bold text-slate-900">{n}</p><p className="text-[11px] text-slate-500">кімнат</p></div>
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-lg font-bold text-slate-900">{totals.on}/{totals.all}</p><p className="text-[11px] text-slate-500">увімкнено</p></div>
                <div className={`rounded-xl p-2 ${totals.alarms ? "bg-rose-50" : "bg-emerald-50"}`}>
                  <p className={`text-lg font-bold ${totals.alarms ? "text-rose-600" : "text-emerald-600"}`}>{totals.alarms}</p>
                  <p className="text-[11px] text-slate-500">тривог</p>
                </div>
              </div>
              <ul className="mt-4 space-y-1.5">
                {rooms.map((r) => {
                  const info = roomInfo(r);
                  return (
                    <li key={r.id}>
                      <button onClick={() => onSelect(r.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-slate-50">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${info.alarm ? "bg-rose-500 animate-pulse-ring" : info.lights ? "bg-amber-400" : info.on ? "bg-emerald-500" : "bg-slate-300"}`} />
                        <span className="min-w-0 flex-1 truncate text-slate-700">{r.name}</span>
                        <span className="shrink-0 text-xs text-slate-400">{info.alarm ? "тривога" : `${info.on}/${r.list.length}`}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-400" />світло</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500" />працює</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-500" />тривога</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
