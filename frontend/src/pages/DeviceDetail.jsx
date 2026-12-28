import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import DeviceControls from "../components/DeviceControls.jsx";
import { Badge, Card, ErrorBox, PageLoader, Tabs } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ROLES, useAuth } from "../lib/auth.jsx";
import { deviceIcon, eventTone, fmtChartTime, fmtDateTime, fmtNum, fmtPower, stateTone } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";
import { useTheme } from "../lib/theme.jsx";

const PERIODS = [
  { value: 24, label: "24 год" },
  { value: 72, label: "3 дні" },
  { value: 168, label: "7 днів" },
];

// Сторінка пристрою: керування, графік телеметрії, мін/макс/середнє, події пристрою
export default function DeviceDetail() {
  const { deviceId } = useParams();
  const { user } = useAuth();
  const { home } = useHome();
  const { chart, tooltipStyle } = useTheme();
  const [device, setDevice] = useState(null);
  const [hours, setHours] = useState(24);
  const [points, setPoints] = useState([]);
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");

  const canAnalytics = user.role !== ROLES.GUEST;

  const loadDevice = useCallback(async () => {
    try {
      const list = await api(`/api/homes/${home.home_id}/devices`);
      const d = list.find((x) => x.device_id === Number(deviceId));
      if (!d) throw new Error("Пристрій не знайдено або немає доступу");
      setDevice(d);
    } catch (e) {
      setError(e.message);
    }
  }, [home.home_id, deviceId]);

  const loadData = useCallback(async () => {
    try {
      const [t, s] = await Promise.all([
        api(`/api/devices/${deviceId}/telemetry?hours=${hours}`),
        api(`/api/devices/${deviceId}/stats?hours=${hours}`),
      ]);
      setPoints(t.map((p) => ({ ...p, time: new Date(p.recorded_at).getTime() })));
      setStats(s);
      if (canAnalytics) setEvents(await api(`/api/homes/${home.home_id}/events?device_id=${deviceId}&limit=10`));
    } catch (e) {
      setError(e.message);
    }
  }, [deviceId, hours, home.home_id, canAnalytics]);

  useEffect(() => { loadDevice(); }, [loadDevice]);
  useEffect(() => { loadData(); }, [loadData]);

  if (error && !device) {
    return (
      <div className="space-y-4">
        <Link to="/app/devices" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />До пристроїв</Link>
        <ErrorBox message={error} />
      </div>
    );
  }
  if (!device) return <PageLoader />;

  const Icon = deviceIcon(device.type_name, device.state);
  const hasValue = !!device.value_unit;

  const onChange = (d) => {
    setDevice((prev) => ({ ...prev, ...d }));
    setTimeout(loadData, 300);
  };

  return (
    <div className="space-y-6">
      <Link to="/app/devices" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" />До пристроїв
      </Link>

      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="rounded-2xl bg-brand-50 p-3 text-brand-700"><Icon className="h-7 w-7" /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-slate-900">{device.name}</h1>
              <Badge tone={stateTone(device.state)}>{device.state}</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {device.type_name} · {device.room_name} · {device.manufacturer} · {device.protocol} · ID {device.external_id}
            </p>
            <p className="mt-1 text-xs text-slate-400">Останнє показання: {fmtDateTime(device.last_seen)}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-slate-500">Потужність</p>
            <p className="text-2xl font-semibold text-slate-900">{fmtPower(device.power_w)}</p>
            {hasValue && <p className="text-sm text-slate-600">{fmtNum(device.value)} {device.value_unit}</p>}
          </div>
        </div>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <DeviceControls device={device} onChange={onChange} canSimulate={user.role === ROLES.OWNER} />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">Телеметрія</h2>
        <Tabs tabs={PERIODS} value={hours} onChange={setHours} />
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MiniStat label="Енергія за період" value={`${fmtNum(stats.energy_kwh, 3)} кВт·год`} />
          <MiniStat label="Потужність мін / макс" value={`${fmtNum(stats.min_power_w)} / ${fmtNum(stats.max_power_w)} Вт`} />
          <MiniStat label="Середня потужність" value={fmtPower(stats.avg_power_w)} />
          {hasValue ? (
            <MiniStat label={`Значення мін / сер / макс`} value={`${fmtNum(stats.min_value)} / ${fmtNum(stats.avg_value)} / ${fmtNum(stats.max_value)} ${device.value_unit}`} />
          ) : (
            <MiniStat label="Кількість показань" value={stats.samples} />
          )}
        </div>
      )}

      <Card className="p-4">
        <p className="mb-2 text-sm font-medium text-slate-700">Потужність, Вт</p>
        {points.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Немає даних за обраний період</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="powerFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chart.primary} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={chart.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fmtChartTime} tick={{ fontSize: 11, fill: chart.axis }} minTickGap={40} />
                <YAxis tick={{ fontSize: 11, fill: chart.axis }} width={50} />
                <Tooltip contentStyle={tooltipStyle} labelFormatter={fmtChartTime} formatter={(v) => [`${fmtNum(v)} Вт`, "Потужність"]} />
                <Area type="stepAfter" dataKey="power_w" stroke={chart.primary} strokeWidth={2} fill="url(#powerFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {hasValue && points.some((p) => p.value !== null) && (
        <Card className="p-4">
          <p className="mb-2 text-sm font-medium text-slate-700">Значення, {device.value_unit}</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fmtChartTime} tick={{ fontSize: 11, fill: chart.axis }} minTickGap={40} />
                <YAxis tick={{ fontSize: 11, fill: chart.axis }} width={50} domain={["auto", "auto"]} />
                <Tooltip contentStyle={tooltipStyle} labelFormatter={fmtChartTime} formatter={(v) => [`${fmtNum(v)} ${device.value_unit}`, "Значення"]} />
                <Line type="stepAfter" dataKey="value" stroke={chart.secondary} strokeWidth={2} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {canAnalytics && (
        <Card>
          <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Події пристрою</h2>
          {events.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Подій ще немає</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {events.map((e) => (
                <li key={e.event_id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <Badge tone={eventTone(e.event_type, e.result)}>{e.event_type}</Badge>
                  <span className="flex-1 text-slate-700">{e.description}</span>
                  <span className="text-xs text-slate-400">{fmtDateTime(e.occurred_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-base font-semibold text-slate-900">{value}</p>
    </Card>
  );
}
