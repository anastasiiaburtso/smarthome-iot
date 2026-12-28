// Спільне для сторінки «Автоматизація» та головної
export const REPEATS = { "щодня": "щодня", "будні": "у будні", "вихідні": "у вихідні" };

export function triggerText(s) {
  if (s.trigger_type === "розклад") return `${(s.schedule_time || "").slice(0, 5)} · ${REPEATS[s.schedule_repeat] || ""}`;
  return `коли спрацює «${s.trigger_device_name || "датчик"}»`;
}

export function actionText(a, unit) {
  if (a.action === "встановити значення") return `${a.target_value}${unit ? ` ${unit}` : ""}`;
  return a.action;
}

export const scenarioIcon = (name = "") => {
  const n = name.toLowerCase();
  if (n.includes("ніч")) return "moon";
  if (n.includes("додому") || n.includes("повернен")) return "home";
  if (n.includes("відпуст")) return "plane";
  if (n.includes("ран")) return "sunrise";
  return "sparkles";
};
