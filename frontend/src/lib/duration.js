// Тривалість гостьового доступу: від хвилин до місяців (усе зберігається в хвилинах)
export const UNITS = [
  { value: 1, label: "хвилин" },
  { value: 60, label: "годин" },
  { value: 1440, label: "днів" },
  { value: 10080, label: "тижнів" },
  { value: 43200, label: "місяців" }, // 30 днів
];

export const PRESETS = [
  { label: "30 хв", minutes: 30 },
  { label: "2 год", minutes: 120 },
  { label: "1 день", minutes: 1440 },
  { label: "3 дні", minutes: 4320 },
  { label: "Тиждень", minutes: 10080 },
  { label: "Місяць", minutes: 43200 },
];

export const MIN_MINUTES = 5;
export const MAX_MINUTES = 366 * 24 * 60;

// 4319 → «2 дн 23 год», 89 → «1 год 29 хв»
export function formatLeft(minutes) {
  if (minutes <= 0) return "0 хв";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days) return hours ? `${days} дн ${hours} год` : `${days} дн`;
  if (hours) return mins ? `${hours} год ${mins} хв` : `${hours} год`;
  return `${mins} хв`;
}

// Дата завершення рахуємо на клієнті від «скільки лишилось» — без проблем із часовими поясами сервера
export const untilText = (minutes) =>
  new Date(Date.now() + minutes * 60000).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
