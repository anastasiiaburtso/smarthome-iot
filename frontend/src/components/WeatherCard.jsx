import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Droplets, Lightbulb, Snowflake, Sun, Wind } from "lucide-react";
import { getWeather, weatherAdvice } from "../lib/weather.js";
import { fmtNum } from "../lib/format.js";
import { Button, Card } from "./ui.jsx";

const ICONS = { sun: Sun, "cloud-sun": CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: Snowflake, storm: CloudLightning };

// Погода за містом з адреси будинку + порада для керування будинком
export default function WeatherCard({ address, devices, insideTemp, onAdvice, busy }) {
  const [weather, setWeather] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setWeather(null);
    setError("");
    getWeather(address)
      .then((w) => alive && setWeather(w))
      .catch((e) => alive && setError(e.message || "Погода недоступна"));
    return () => { alive = false; };
  }, [address]);

  if (error) {
    return (
      <Card className="flex items-center gap-3 p-4 text-sm text-slate-500">
        <Cloud className="h-5 w-5 text-slate-400" />Погода недоступна: {error}
      </Card>
    );
  }
  if (!weather) return <Card className="h-[104px] animate-pulse p-4" />;

  const Icon = ICONS[weather.icon] || Cloud;
  const advice = weatherAdvice(weather, devices);

  return (
    <Card className="p-4">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-600"><Icon className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">Надворі · {weather.city} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="hover:underline">Open-Meteo</a></p>
          <p className="flex items-center gap-2">
            <span className="text-2xl font-bold text-slate-900">{Math.round(weather.temperature)}°</span>
            <span className="text-sm leading-tight text-slate-600">{weather.text}, відчувається як {Math.round(weather.feelsLike)}°</span>
          </p>
        </div>
        <div className="hidden shrink-0 space-y-0.5 text-right text-xs text-slate-500 sm:block">
          <p className="flex items-center justify-end gap-1"><Droplets className="h-3.5 w-3.5" />{weather.humidity}%</p>
          <p className="flex items-center justify-end gap-1"><Wind className="h-3.5 w-3.5" />{fmtNum(weather.wind / 3.6, 1)} м/с</p>
          {insideTemp !== null && <p>вдома {fmtNum(insideTemp)}°</p>}
        </div>
      </div>
      {advice && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <Lightbulb className="h-4 w-4 shrink-0" />
          <span className="flex-1">{advice.text}</span>
          {advice.devices && (
            <Button size="sm" variant="secondary" loading={busy} onClick={() => onAdvice(advice)}>
              {advice.action === "увімкнути" ? "Увімкнути" : "Вимкнути"}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
