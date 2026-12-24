import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { deviceIcon, fmtNum, fmtPower, isOn, stateTone } from "../lib/format.js";
import DeviceControls from "./DeviceControls.jsx";
import { Badge, Card } from "./ui.jsx";

// Плитка пристрою на дашборді: іконка, стан, потужність і швидке керування
export default function DeviceCard({ device, onChange, canSimulate }) {
  const Icon = deviceIcon(device.type_name, device.state);
  const active = isOn(device) || device.state === "відімкнено";
  const alarm = device.state === "спрацював";

  return (
    <Card className={`flex flex-col p-4 transition ${alarm ? "border-rose-300 ring-2 ring-rose-100" : ""}`}>
      <div className="flex items-start gap-3">
        <div className={`rounded-xl p-2.5 ${alarm ? "bg-rose-100 text-rose-600" : active ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-500"}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <Link to={`/app/devices/${device.device_id}`} className="group flex items-center gap-1">
            <p className="truncate font-medium text-slate-900 group-hover:text-brand-700">{device.name}</p>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-brand-600" />
          </Link>
          <p className="text-xs text-slate-500">{device.type_name}</p>
        </div>
        <Badge tone={stateTone(device.state)}>{device.state || "—"}</Badge>
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
        <span>Потужність: <b className="font-medium text-slate-700">{fmtPower(device.power_w)}</b></span>
        {device.value !== null && device.value_unit && (
          <span>Значення: <b className="font-medium text-slate-700">{fmtNum(device.value)} {device.value_unit}</b></span>
        )}
      </div>

      <div className="mt-3 border-t border-slate-100 pt-3">
        <DeviceControls device={device} onChange={onChange} canSimulate={canSimulate} compact />
      </div>
    </Card>
  );
}
