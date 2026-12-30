import { useEffect, useState } from "react";
import { CalendarClock, CalendarDays, Coins, TrendingDown, TrendingUp, Zap } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Card, ErrorBox, PageHeader, PageLoader, Stat, Tabs } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { fmtMoney, fmtNum, fmtShortDate } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";
import { useTheme } from "../lib/theme.jsx";

const PERIODS = [
  { value: 7, label: "7 днів" },
  { value: 14, label: "14 днів" },
  { value: 30, label: "30 днів" },
];

// Енергоаналітика (FR-13): E = Σ P·Δt, C = E · тариф, розподіл за днями, кімнатами, пристроями
export default function Energy() {
  const { home } = useHome();
  const { chart, tooltipStyle } = useTheme();
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    api(`/api/homes/${home.home_id}/energy?days=${days}`).then(setData).catch((e) => setError(e.message));
  }, [home.home_id, days]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Енергоспоживання"
        subtitle={`Тариф ${fmtNum(home.tariff_uah_kwh, 2)} грн/кВт·год · розрахунок E = Σ P·Δt, вартість C = E × тариф`}
        actions={<Tabs tabs={PERIODS} value={days} onChange={setDays} />}
      />
      <ErrorBox message={error} />
      {!data ? <PageLoader /> : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat icon={Zap} label="Спожито за період" value={`${fmtNum(data.total_kwh, 2)} кВт·год`}
              hint={data.change_pct === null ? "немає даних за попередній період"
                : `${data.change_pct > 0 ? "▲ +" : "▼ "}${fmtNum(data.change_pct)}% за добу до попередніх ${days} дн.`} />
            <Stat icon={Coins} label="Вартість" value={fmtMoney(data.cost_uah)} tone="amber" />
            <Stat icon={CalendarDays} label="Середнє за добу" value={`${fmtNum(data.avg_daily_kwh, 2)} кВт·год`} tone="blue"
              hint={`за ${data.full_days} повн. дн. (без сьогодні)`} />
            <Stat icon={TrendingUp} label="Максимум за добу" value={`${fmtNum(data.max_day?.kwh, 2)} кВт·год`}
              hint={data.max_day ? `${fmtShortDate(data.max_day.date)} · мінімум ${fmtNum(data.min_day?.kwh, 2)}` : ""} tone="violet" />
          </div>

          {/* Порівняння та прогноз */}
          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            <div className="flex items-center gap-3">
              <span className={`rounded-xl p-2.5 ${data.change_pct > 0 ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
                {data.change_pct > 0 ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
              </span>
              <div>
                <p className="text-sm text-slate-500">Середнє за добу порівняно з попереднім періодом</p>
                <p className="font-semibold text-slate-900">
                  {data.change_pct === null ? "—" : `${data.change_pct > 0 ? "більше на " : "менше на "}${fmtNum(Math.abs(data.change_pct))}%`}
                  <span className="font-normal text-slate-500"> · {fmtNum(data.prev_total_kwh / days, 2)} → {fmtNum(data.avg_daily_kwh, 2)} кВт·год/добу</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-brand-50 p-2.5 text-brand-600"><CalendarClock className="h-5 w-5" /></span>
              <div>
                <p className="text-sm text-slate-500">Прогноз на поточний місяць (середнє за повну добу × днів у місяці)</p>
                <p className="font-semibold text-slate-900">≈ {fmtNum(data.forecast_month_kwh, 0)} кВт·год · {fmtMoney(data.forecast_month_cost_uah)}</p>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <p className="mb-3 text-sm font-medium text-slate-700">Споживання за днями, кВт·год</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.by_day} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="date" tickFormatter={fmtShortDate} tick={{ fontSize: 11, fill: chart.axis }} />
                  <YAxis tick={{ fontSize: 11, fill: chart.axis }} width={45} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={(d) => new Date(d).toLocaleDateString("uk-UA")}
                    formatter={(v, _n, p) => [`${fmtNum(v, 2)} кВт·год (${fmtMoney(p.payload.cost_uah)})`, "Спожито"]} />
                  <Bar dataKey="kwh" radius={[4, 4, 0, 0]}>
                    {data.by_day.map((d) => (
                      <Cell key={d.date} fill={d.date === data.max_day?.date ? chart.secondary : chart.primary} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-4">
              <p className="mb-4 text-sm font-medium text-slate-700">За кімнатами</p>
              <ShareBars items={data.by_room.map((r) => ({ key: r.room_name, label: r.room_name, kwh: r.kwh, share: r.share_pct }))} />
            </Card>
            <Card className="p-4">
              <p className="mb-4 text-sm font-medium text-slate-700">Найбільші споживачі</p>
              <ShareBars items={data.by_device.slice(0, 6).map((d) => ({ key: d.device_id, label: d.name, sub: d.room_name, kwh: d.kwh, share: d.share_pct }))} />
            </Card>
          </div>

          <Card>
            <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Звіт за пристроями</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50/60">
                  <tr>
                    <th className="table-th">Пристрій</th>
                    <th className="table-th">Кімната</th>
                    <th className="table-th text-right">кВт·год</th>
                    <th className="table-th text-right">Вартість</th>
                    <th className="table-th text-right">Частка</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.by_device.map((d) => (
                    <tr key={d.device_id}>
                      <td className="table-td font-medium text-slate-900">{d.name}</td>
                      <td className="table-td">{d.room_name}</td>
                      <td className="table-td text-right">{fmtNum(d.kwh, 3)}</td>
                      <td className="table-td text-right">{fmtMoney(d.cost_uah)}</td>
                      <td className="table-td text-right">{fmtNum(d.share_pct, 1)}%</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50/60 font-semibold">
                  <tr>
                    <td className="table-td" colSpan={2}>Разом</td>
                    <td className="table-td text-right">{fmtNum(data.total_kwh, 3)}</td>
                    <td className="table-td text-right">{fmtMoney(data.cost_uah)}</td>
                    <td className="table-td text-right">100%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

// Горизонтальні смуги з часткою споживання
function ShareBars({ items }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-500">Немає даних</p>;
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.key}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-slate-700">{it.label}{it.sub && <span className="text-slate-400"> · {it.sub}</span>}</span>
            <span className="shrink-0 font-medium text-slate-900">{fmtNum(it.kwh, 2)} кВт·год · {fmtNum(it.share, 1)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(it.share, 1)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
