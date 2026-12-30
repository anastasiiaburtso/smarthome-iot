import { useEffect, useRef, useState } from "react";
import {
  Bath, BedDouble, Boxes, Car, ChevronDown, ChevronUp, CookingPot, DoorOpen, Flame, Hand, Home, Lightbulb, RotateCcw, RotateCw,
  Sofa, Thermometer, TreePine, TriangleAlert, X,
} from "lucide-react";
import { deviceIcon, fmtNum, isOn } from "../lib/format.js";
import { floorName, floorShort } from "../lib/floors.js";

// Іконка кімнати за назвою; для інших назв — будиночок
function roomIcon(name = "") {
  const n = name.toLowerCase();
  if (n.includes("вітал") || n.includes("гостин")) return Sofa;
  if (n.includes("кух")) return CookingPot;
  if (n.includes("спал") || n.includes("дитяч")) return BedDouble;
  if (n.includes("ван") || n.includes("туал")) return Bath;
  if (n.includes("передпок") || n.includes("коридор") || n.includes("хол")) return DoorOpen;
  if (n.includes("гараж")) return Car;
  if (n.includes("котел") || n.includes("котель")) return Flame;
  if (n.includes("веранд") || n.includes("терас")) return TreePine;
  return Home;
}

const roomInfo = (r) => ({
  alarm: r.list.some((d) => d.state === "спрацював"),
  alarms: r.list.filter((d) => d.state === "спрацював").length,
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

const PLANE_W = 440;   // «план» поверху до повороту, px
const PLANE_H = 330;
const GAP = 120;       // відстань між поверхами
const LIFT = 70;       // поверхи над вибраним додатково «відлітають» вгору
const VIEW = { rx: 58, rz: -42 };

// Стіна, що «стоїть» на краю плану (вгору), і бортик фундаменту, що «звисає» вниз.
// Які краї зараз «задні» (там стіни), а які «передні» (там видно фундамент) — залежить від кута повороту.
const EDGE_BOX = {
  top: (t) => ({ left: 0, right: 0, top: 0, height: t }),
  bottom: (t) => ({ left: 0, right: 0, bottom: 0, height: t }),
  left: (t) => ({ top: 0, bottom: 0, left: 0, width: t }),
  right: (t) => ({ top: 0, bottom: 0, right: 0, width: t }),
};
const UP = { top: ["top", "rotateX(90deg)"], bottom: ["bottom", "rotateX(-90deg)"], left: ["left", "rotateY(-90deg)"], right: ["right", "rotateY(90deg)"] };
const DOWN = { top: ["top", "rotateX(-90deg)"], bottom: ["bottom", "rotateX(90deg)"], left: ["left", "rotateY(90deg)"], right: ["right", "rotateY(-90deg)"] };

function backEdges(rz) {
  const a = (rz * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return { top: c > 0.02, bottom: c < -0.02, left: s < -0.02, right: s > 0.02 };
}

function Edge({ side, size, up, style, className = "" }) {
  const [origin, transform] = (up ? UP : DOWN)[side];
  return <span className={`pointer-events-none absolute ${className}`} style={{ ...EDGE_BOX[side](size), transformOrigin: origin, transform, ...style }} />;
}

// Точки для кількох тривог в одній кімнаті: по колу навколо центру
function ripplePositions(n) {
  if (n <= 1) return [[50, 50]];
  return Array.from({ length: n }, (_, k) => {
    const a = (2 * Math.PI * k) / n - Math.PI / 2;
    return [50 + 26 * Math.cos(a), 50 + 26 * Math.sin(a)];
  });
}

/**
 * Ізометричний будинок на CSS 3D (власна графіка, без фото, моделей і бібліотек).
 * • кілька поверхів — розкладений вигляд (exploded view): вибраний поверх у центрі,
 *   верхні піднімаються й стають прозорими, нижні йдуть у тінь;
 * • перемикання поверхів — кнопки ↑ ↓ або список; поворот — потягнути мишкою / пальцем;
 * • кімната: світло → тепла підлога, тривога → червона підлога з хвилями, вибір → табличка піднімається.
 */
export default function HousePlan({ rooms, selected, onSelect, title, embedded = false, footer = null }) {
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => b - a); // згори вниз
  const multi = floors.length > 1;
  const defaultFloor = floors.includes(1) ? 1 : floors[floors.length - 1];
  const [active, setActive] = useState(defaultFloor);
  const [view, setView] = useState(VIEW);
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);
  const moved = useRef(false);

  const current = rooms.find((r) => r.id === selected) || null;
  // Вибрали кімнату на іншому поверсі (зі списку) — показуємо її поверх
  useEffect(() => { if (current && current.floor !== active) setActive(current.floor); }, [current, active]);
  useEffect(() => { if (!floors.includes(active)) setActive(defaultFloor); }, [floors, active, defaultFloor]);

  const goFloor = (f) => {
    setActive(f);
    if (current && current.floor !== f) onSelect(null);
  };
  const idx = floors.indexOf(active);
  const up = idx > 0 ? floors[idx - 1] : null;
  const down = idx < floors.length - 1 ? floors[idx + 1] : null;

  // Поворот перетягуванням (миша із затиснутою кнопкою або палець)
  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, ...view };
    moved.current = false;
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!moved.current && Math.hypot(dx, dy) < 5) return;
    if (!moved.current) { e.currentTarget.setPointerCapture?.(e.pointerId); setDragging(true); }
    moved.current = true;
    setView({
      rz: d.rz - dx * 0.4, // без обмежень — будинок можна обертати на 360°
      rx: Math.max(42, Math.min(70, d.rx - dy * 0.2)),
    });
  };
  const onPointerUp = () => { drag.current = null; setDragging(false); };
  // Поворот кнопками на 90° і повернення до стартового вигляду найкоротшим шляхом
  const turn = (deg) => setView((v) => ({ ...v, rz: v.rz + deg }));
  const resetView = () => setView((v) => ({ rx: VIEW.rx, rz: v.rz - ((((v.rz - VIEW.rz) % 360) + 540) % 360 - 180) }));
  const back = backEdges(view.rz);
  const clickRoom = (id) => {
    if (moved.current) return; // це було перетягування, а не клік
    onSelect(selected === id ? null : id);
  };

  const totals = rooms.reduce((s, r) => ({
    on: s.on + roomInfo(r).on, all: s.all + r.list.length, alarms: s.alarms + r.list.filter((d) => d.state === "спрацював").length,
  }), { on: 0, all: 0, alarms: 0 });
  const rotated = view.rx !== VIEW.rx || ((((view.rz - VIEW.rz) % 360) + 360) % 360) > 0.5;

  return (
    <div className={embedded ? "flex h-full flex-col" : "overflow-hidden rounded-3xl border border-slate-200 bg-surface"}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">План будинку</p>
          <h2 className="text-lg font-semibold text-slate-900">
            {title}{multi && <span className="font-normal text-slate-400"> · {floors.length} рівні</span>}
          </h2>
        </div>
        <button onClick={() => onSelect(null)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${selected === null ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
          <Boxes className="h-4 w-4" />Усі кімнати
        </button>
      </div>

      <div className={embedded ? "relative flex flex-1 flex-col" : "grid lg:grid-cols-[minmax(0,1fr)_300px]"}>
        {/* ---------- Сцена ---------- */}
        <div
          className={`iso-stage relative flex touch-pan-y select-none items-center justify-center overflow-hidden ${embedded ? (multi ? "min-h-[340px] flex-1 sm:min-h-[420px]" : "min-h-[290px] flex-1 sm:min-h-[360px]") : multi ? "h-[340px] sm:h-[440px]" : "h-[290px] sm:h-[380px]"} cursor-grab active:cursor-grabbing`}
          style={{ "--rx": `${view.rx}deg`, "--rz": `${view.rz}deg` }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onDoubleClick={resetView}>
          <div className="pointer-events-none absolute inset-x-10 bottom-6 h-24 rounded-full bg-brand-500/15 blur-3xl" />

          <div className={`origin-center transition-transform duration-500 ${embedded && current ? "lg:-translate-x-36" : ""} ${multi ? "translate-x-5 translate-y-6 scale-[.62] sm:translate-x-0 sm:scale-[.85] xl:scale-95" : "scale-[.7] sm:scale-90 xl:scale-100"}`}>
            <div className={`iso-plane relative ${dragging ? "" : "iso-animate"}`} style={{ width: PLANE_W, height: PLANE_H }}>
              {floors.map((f) => {
                const isActive = f === active;
                const z = (f - active) * GAP + (f > active ? LIFT : 0);
                const floorRooms = rooms.filter((r) => r.floor === f);
                const n = floorRooms.length;
                const cols = n <= 2 ? Math.max(n, 1) : n <= 4 ? 2 : n <= 6 ? 3 : 4;
                const spanOf = (i) => (n % cols && i === n - 1 ? cols - (n % cols) + 1 : 1);
                return (
                  <div key={f} className={`iso-floor-layer absolute inset-0 ${isActive ? "" : "pointer-events-none"}`}
                    style={{ transform: `translateZ(${z}px)`, opacity: isActive ? 1 : f > active ? 0.13 : 0.4 }}>
                    {/* Стіни й плита перекриття */}
                    {["top", "bottom", "left", "right"].map((side) => (back[side] ? (
                      <Edge key={side} side={side} up size={isActive ? 58 : 30}
                        className={`rounded-sm ${isActive ? "opacity-90" : "opacity-60"}`}
                        style={{ background: side === "top" || side === "bottom" ? "linear-gradient(to bottom, #a78bfa, #7c3aed)" : "linear-gradient(to right, #6d28d9, #8b5cf6)" }} />
                    ) : (
                      <Edge key={side} side={side} up={false} size={16} style={{ background: side === "top" || side === "bottom" ? "#5b21b6" : "#4c1d95" }} />
                    )))}
                    <div className="grid h-full border-2 border-[#7c3aed] bg-[#7c3aed]"
                      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gridAutoRows: "1fr", gap: 3 }}>
                      {floorRooms.map((r, i) => {
                        const Icon = roomIcon(r.name);
                        const info = roomInfo(r);
                        const sel = selected === r.id;
                        const dim = isActive && selected !== null && !sel;
                        return (
                          <button key={r.id} onClick={() => clickRoom(r.id)} aria-pressed={sel} aria-label={r.name} tabIndex={isActive ? 0 : -1}
                            className="iso-room group relative text-left focus:outline-none" style={{ gridColumn: `span ${spanOf(i)}` }}>
                            <span className={`iso-floor absolute inset-0 ${
                              info.alarm ? "bg-rose-200 dark:bg-[#4c1d2b]"
                                : sel ? "bg-[#ede9fe] dark:bg-[#3b2a63]"
                                  : info.lights ? "bg-[#fef3c7] dark:bg-[#3a2f1c]" : "bg-[#faf9ff] dark:bg-[#1e1a2e]"
                            } ${dim ? "opacity-50" : ""} group-hover:brightness-[.97]`}>
                              <span className="absolute inset-0 opacity-[.35] [background-image:linear-gradient(rgba(124,58,237,.18)_1px,transparent_1px),linear-gradient(90deg,rgba(124,58,237,.18)_1px,transparent_1px)] [background-size:22px_22px]" />
                            </span>
                            {["top", "bottom", "left", "right"].filter((side) => back[side]).map((side) => (
                              <Edge key={side} side={side} up size={14} style={{ background: side === "top" || side === "bottom" ? "rgb(196 181 253 / .7)" : "rgb(167 139 250 / .7)" }} />
                            ))}
                            {/* Світло й тривоги — у власному «шарі» кімнати, обрізаному її межами */}
                            {(info.alarms > 0 || (isActive && info.lights)) && (
                              <span className="pointer-events-none absolute inset-0 overflow-hidden" style={{ transform: "translateZ(1px)" }}>
                                {isActive && info.lights && !info.alarm && (
                                  <span className="absolute left-1/2 top-1/2 h-28 w-28 rounded-full bg-amber-300/60 blur-xl" style={{ margin: "-56px 0 0 -56px" }} />
                                )}
                                {/* Хвилі тривоги: окреме коло навколо кожного датчика, що спрацював */}
                                {ripplePositions(info.alarms).slice(0, info.alarms).map(([x, y], k) => {
                                  const size = info.alarms > 1 ? 64 : 96;
                                  return (
                                    <span key={k} className="absolute h-0 w-0" style={{ left: `${x}%`, top: `${y}%` }}>
                                      <span className="iso-ripple absolute rounded-full border-[3px] border-rose-500"
                                        style={{ width: size, height: size, left: -size / 2, top: -size / 2, animationDelay: `${k * 0.4}s` }} />
                                      <span className="absolute h-3 w-3 rounded-full bg-rose-500 shadow-[0_0_12px_rgb(244_63_94)]" style={{ left: -6, top: -6 }} />
                                    </span>
                                  );
                                })}
                              </span>
                            )}
                            {/* Табличка над кімнатою — лише на вибраному поверсі */}
                            {isActive && (
                              <span className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
                                <span className="iso-pin absolute left-0 top-0">
                                <span className="absolute left-0 top-0 flex -translate-x-1/2 -translate-y-full flex-col items-center">
                                  <span className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[13px] font-semibold shadow-lg ring-1 ${
                                    info.alarm ? "bg-rose-600 text-white ring-rose-700"
                                      : sel ? "bg-brand-600 text-white ring-brand-700" : "bg-surface text-slate-900 ring-slate-200"}`}>
                                    {info.alarm ? <TriangleAlert className="h-4 w-4" /> : <Icon className={`h-4 w-4 ${sel ? "" : "text-brand-600"}`} />}
                                    {r.name}
                                    {info.alarms > 1 && <span className="rounded-full bg-white/25 px-1.5 text-[11px]">×{info.alarms}</span>}
                                    {info.lights && !info.alarm && <Lightbulb className={`h-3.5 w-3.5 ${sel ? "text-amber-200" : "text-amber-500"}`} />}
                                    {info.temp !== null && <span className={`text-xs font-medium ${info.alarm || sel ? "text-white/80" : "text-slate-500"}`}>{fmtNum(info.temp)}°</span>}
                                  </span>
                                  <span className={`iso-stem w-0.5 ${info.alarm ? "bg-rose-600" : sel ? "bg-brand-600" : "bg-slate-300"}`} />
                                  <span className={`-mb-[3px] h-1.5 w-1.5 rounded-full ${info.alarm ? "bg-rose-600" : sel ? "bg-brand-600" : "bg-slate-400"}`} />
                                </span>
                                </span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Перемикач поверхів */}
          {multi && (
            <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-slate-200 bg-surface/90 p-1.5 shadow-lg backdrop-blur"
              onPointerDown={(e) => e.stopPropagation()}>
              <button onClick={() => up !== null && goFloor(up)} disabled={up === null} aria-label="Поверх вище"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
              {floors.map((f) => {
                const alarm = rooms.some((r) => r.floor === f && roomInfo(r).alarm);
                return (
                  <button key={f} onClick={() => goFloor(f)} title={floorName(f)} aria-label={floorName(f)} aria-current={f === active}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold transition ${f === active ? "bg-brand-600 text-white shadow-glow" : "text-slate-600 hover:bg-slate-100"}`}>
                    {floorShort(f)}
                    {alarm && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-surface animate-pulse-ring" />}
                  </button>
                );
              })}
              <button onClick={() => down !== null && goFloor(down)} disabled={down === null} aria-label="Поверх нижче"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
            </div>
          )}

          {multi && (
            <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white shadow-glow">
              {floorName(active)} · {rooms.filter((r) => r.floor === active).length} прим.
            </div>
          )}
          <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-2 text-xs text-slate-400">
            <span className="pointer-events-none inline-flex items-center gap-1"><Hand className="h-3.5 w-3.5" /><span className="hidden sm:inline">Потягніть, щоб обертати на 360° · натисніть кімнату</span><span className="sm:hidden">Потягніть, щоб обертати</span></span>
            <span className="inline-flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
              <button onClick={() => turn(90)} aria-label="Повернути ліворуч на 90°" title="Повернути на 90°"
                className="rounded-full bg-slate-100 p-1 text-slate-600 hover:bg-slate-200"><RotateCcw className="h-3.5 w-3.5" /></button>
              <button onClick={() => turn(-90)} aria-label="Повернути праворуч на 90°" title="Повернути на 90°"
                className="rounded-full bg-slate-100 p-1 text-slate-600 hover:bg-slate-200"><RotateCw className="h-3.5 w-3.5" /></button>
              {rotated && (
                <button onClick={resetView} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 hover:bg-slate-200">Скинути</button>
              )}
            </span>
          </div>
        </div>

        {/* ---------- Інформація ---------- */}
        {embedded ? (current && (
          <aside className="border-t border-slate-100 p-5 lg:absolute lg:right-4 lg:top-4 lg:z-20 lg:max-h-[calc(100%-2rem)] lg:w-72 lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-surface/95 lg:shadow-xl lg:backdrop-blur">
            <RoomDetails room={current} multi={multi} onClose={() => onSelect(null)} />
          </aside>
        )) : (
        <aside className="border-t border-slate-100 p-5 lg:border-l lg:border-t-0">
          {current ? <RoomDetails room={current} multi={multi} /> : (
            <>
              <p className="font-semibold text-slate-900">Увесь будинок</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-lg font-bold text-slate-900">{rooms.length}</p><p className="text-[11px] text-slate-500">кімнат</p></div>
                <div className="rounded-xl bg-slate-50 p-2"><p className="text-lg font-bold text-slate-900">{totals.on}/{totals.all}</p><p className="text-[11px] text-slate-500">увімкнено</p></div>
                <div className={`rounded-xl p-2 ${totals.alarms ? "bg-rose-50" : "bg-emerald-50"}`}>
                  <p className={`text-lg font-bold ${totals.alarms ? "text-rose-600" : "text-emerald-600"}`}>{totals.alarms}</p>
                  <p className="text-[11px] text-slate-500">тривог</p>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {floors.map((f) => (
                  <div key={f}>
                    {multi && (
                      <button onClick={() => goFloor(f)}
                        className={`mb-1 text-[11px] font-semibold uppercase tracking-wide ${f === active ? "text-brand-600" : "text-slate-400 hover:text-slate-600"}`}>
                        {floorName(f)}
                      </button>
                    )}
                    <ul className="space-y-0.5">
                      {rooms.filter((r) => r.floor === f).map((r) => {
                        const info = roomInfo(r);
                        return (
                          <li key={r.id}>
                            <button onClick={() => onSelect(r.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition hover:bg-slate-50">
                              <span className={`h-2 w-2 shrink-0 rounded-full ${info.alarm ? "bg-rose-500 animate-pulse-ring" : info.lights ? "bg-amber-400" : info.on ? "bg-emerald-500" : "bg-slate-300"}`} />
                              <span className="min-w-0 flex-1 truncate text-slate-700">{r.name}</span>
                              <span className="shrink-0 text-xs text-slate-400">{info.alarm ? "тривога" : `${info.on}/${r.list.length}`}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-400" />світло</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500" />працює</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-rose-500" />тривога</span>
          </div>
        </aside>
        )}
      </div>
      {footer}
    </div>
  );
}

function RoomDetails({ room, multi, onClose }) {
  const info = roomInfo(room);
  const Icon = roomIcon(room.name);
  return (
    <>
      <div className="flex items-center gap-3">
        <span className={`rounded-xl p-2.5 text-white ${info.alarm ? "bg-rose-500" : "bg-brand-600"}`}><Icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{room.name}</p>
          <p className="text-xs text-slate-500">
            {multi ? `${floorName(room.floor)} · ` : ""}{info.on} з {room.list.length} увімкнено{info.temp !== null ? ` · ${fmtNum(info.temp)}°` : ""}
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="Закрити" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4" /></button>
        )}
      </div>
      {room.list.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">У кімнаті ще немає пристроїв</p>
      ) : (
        <ul className="mt-4 space-y-1.5">
          {room.list.map((d) => {
            const DIcon = deviceIcon(d.type_name, d.state);
            return (
              <li key={d.device_id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <DIcon className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="min-w-0 flex-1 truncate text-slate-700">{d.name}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${stateClass(d)}`}>{!d.is_online ? "офлайн" : d.type_name === "датчик клімату" && d.value !== null ? `${Math.round(d.value)}%` : d.state || "—"}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">Плитки нижче показують лише цю кімнату</p>
    </>
  );
}
