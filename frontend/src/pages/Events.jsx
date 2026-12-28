import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorBox, PageHeader, PageLoader } from "../components/ui.jsx";
import { api, qs } from "../lib/api.js";
import { EVENT_TYPES, eventTone, fmtDateTime } from "../lib/format.js";
import { useHome } from "../lib/home.jsx";

const PAGE = 25;

// Журнал подій (FR-12) з фільтрами за типом, пристроєм і датами та посторінковим переглядом
export default function Events() {
  const { home } = useHome();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ event_type: params.get("event_type") || "", device_id: "", date_from: "", date_to: "" });
  const [page, setPage] = useState(0);
  const [events, setEvents] = useState(null);
  const [devices, setDevices] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/homes/${home.home_id}/devices`).then(setDevices).catch(() => {});
  }, [home.home_id]);

  useEffect(() => {
    setEvents(null);
    api(`/api/homes/${home.home_id}/events${qs({ ...filters, limit: PAGE + 1, offset: page * PAGE })}`)
      .then((list) => { setEvents(list); setError(""); })
      .catch((e) => setError(e.message));
  }, [home.home_id, filters, page]);

  const set = (field) => (e) => { setFilters({ ...filters, [field]: e.target.value }); setPage(0); };
  const hasNext = events && events.length > PAGE;
  const shown = events ? events.slice(0, PAGE) : [];
  const anyFilter = Object.values(filters).some(Boolean);

  return (
    <div>
      <PageHeader title="Журнал подій" subtitle="Команди, інциденти, зміни доступу та виконання сценаріїв" />
      <ErrorBox message={error} className="mb-4" />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <select className="field" value={filters.event_type} onChange={set("event_type")} aria-label="Тип події">
            <option value="">Усі типи</option>
            {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select className="field" value={filters.device_id} onChange={set("device_id")} aria-label="Пристрій">
            <option value="">Усі пристрої</option>
            {devices.map((d) => <option key={d.device_id} value={d.device_id}>{d.name}</option>)}
          </select>
          <input type="date" className="field" value={filters.date_from} onChange={set("date_from")} aria-label="З дати" />
          <input type="date" className="field" value={filters.date_to} onChange={set("date_to")} aria-label="По дату" />
          <Button variant="secondary" disabled={!anyFilter}
            onClick={() => { setFilters({ event_type: "", device_id: "", date_from: "", date_to: "" }); setPage(0); }}>
            Скинути фільтри
          </Button>
        </div>

        {!events ? <PageLoader /> : shown.length === 0 ? (
          <EmptyState icon={ScrollText} title="Подій не знайдено" text={anyFilter ? "Змініть умови фільтрації." : "Тут з’являться дії з пристроями та тривоги."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50/60">
                <tr>
                  <th className="table-th">Час</th>
                  <th className="table-th">Тип</th>
                  <th className="table-th">Опис</th>
                  <th className="table-th">Пристрій</th>
                  <th className="table-th">Ініціатор</th>
                  <th className="table-th">Статус</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((e) => (
                  <tr key={e.event_id} className="align-top hover:bg-slate-50/60">
                    <td className="table-td whitespace-nowrap text-slate-500">{fmtDateTime(e.occurred_at)}</td>
                    <td className="table-td"><Badge tone={eventTone(e.event_type, e.result)}>{e.event_type}</Badge></td>
                    <td className="table-td min-w-[260px]">{e.description}</td>
                    <td className="table-td">{e.device_name || "—"}</td>
                    <td className="table-td">{e.user_name || <span className="text-slate-400">система</span>}</td>
                    <td className="table-td">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={e.result === "успіх" ? "green" : "red"}>{e.result}</Badge>
                        {e.notification_status && <Badge tone="blue">сповіщення {e.notification_status}</Badge>}
                        {e.alarm_status && <Badge tone="violet">охорона: {e.alarm_status}</Badge>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
          <span>Сторінка {page + 1}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" />Попередня</Button>
            <Button size="sm" variant="secondary" disabled={!hasNext} onClick={() => setPage(page + 1)}>Наступна<ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
