import {
  Activity, Cctv, CloudFog, Cpu, DoorOpen, Droplets, Flame, Lightbulb, Lock, LockOpen, Plug, Thermometer, Waves } from "lucide-react";

// Форматування дат, чисел і відповідність «тип пристрою → іконка»

const locale = "uk-UA";

export const fmtDateTime = (s) =>
  s ? new Date(s).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export const fmtTime = (s) =>
  s ? new Date(s).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "—";

export const fmtShortDate = (s) =>
  new Date(s).toLocaleDateString(locale, { day: "2-digit", month: "2-digit" });

export const fmtChartTime = (s) =>
  new Date(s).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const fmtNum = (n, digits = 1) =>
  n === null || n === undefined ? "—" : Number(n).toLocaleString(locale, { maximumFractionDigits: digits });

export const fmtPower = (w) => {
  if (w === null || w === undefined) return "—";
  return w >= 1000 ? `${fmtNum(w / 1000, 2)} кВт` : `${fmtNum(w, 1)} Вт`;
};

export const fmtMoney = (uah) => `${fmtNum(uah, 2)} грн`;

export function deviceIcon(typeName, state) {
  switch (typeName) {
    case "освітлення": return Lightbulb;
    case "термостат": return Thermometer;
    case "замок": return state === "відімкнено" ? LockOpen : Lock;
    case "камера": return Cctv;
    case "розумна розетка": return Plug;
    case "датчик диму": return Flame;
    case "датчик чадного газу": return CloudFog;
    case "датчик витоку води": return Droplets;
    case "датчик руху": return Activity;
    case "датчик відкриття": return DoorOpen;
    case "датчик клімату": return Waves;
    default: return Cpu;
  }
}

// Колір бейджа стану пристрою
export function stateTone(state) {
  switch (state) {
    case "увімкнено": case "норма": return "green";
    case "замкнено": return "blue";
    case "відімкнено": return "amber";
    case "спрацював": return "red";
    default: return "gray";
  }
}

export const isOn = (d) => d.state === "увімкнено";

export function eventTone(type, result) {
  if (result === "помилка") return "red";
  switch (type) {
    case "інцидент": return "red";
    case "команда": return "blue";
    case "зміна доступу": return "amber";
    case "виконання сценарію": return "teal";
    default: return "gray";
  }
}

export const EVENT_TYPES = ["команда", "інцидент", "зміна доступу", "виконання сценарію"];
