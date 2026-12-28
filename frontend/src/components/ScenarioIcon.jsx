import { House, Moon, Plane, Sparkles, Sunrise } from "lucide-react";
import { scenarioIcon } from "../lib/scenarios.js";

const ICONS = { moon: Moon, home: House, plane: Plane, sunrise: Sunrise, sparkles: Sparkles };
const TONES = {
  moon: "bg-indigo-100 text-indigo-600", home: "bg-emerald-100 text-emerald-600", plane: "bg-sky-100 text-sky-600",
  sunrise: "bg-amber-100 text-amber-600", sparkles: "bg-brand-100 text-brand-600",
};

export default function ScenarioIcon({ name, className = "h-10 w-10" }) {
  const key = scenarioIcon(name);
  const Icon = ICONS[key];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl ${TONES[key]} ${className}`}>
      <Icon className="h-5 w-5" />
    </span>
  );
}
