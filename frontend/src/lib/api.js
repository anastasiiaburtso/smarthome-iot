// Клієнт API: усі запити до бекенду FastAPI проходять через функцію api()

// Адреса бекенду: локально — 127.0.0.1:8000, на хостингу — зі змінної VITE_API_URL під час збирання
const RAW_API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
// Render передає внутрішнє ім'я сервісу (напр. smarthome-api-a2i9) — доповнюємо до публічної адреси
const API_HOST = RAW_API_URL.includes(".") ? RAW_API_URL : `${RAW_API_URL}.onrender.com`;
export const API_URL = RAW_API_URL.startsWith("http") ? RAW_API_URL : `https://${API_HOST}`;
const TOKEN_KEY = "smarthome_token";

// Токен JWT зберігаємо в localStorage, щоб вхід не зникав після оновлення сторінки
export const tokenStore = {
  get() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token) {
    try { localStorage.setItem(TOKEN_KEY, token); } catch { /* приватний режим браузера */ }
  },
  clear() {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  },
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Назви полів для зрозумілих повідомлень про помилки валідації (код 422)
const FIELD_NAMES = {
  email: "Email", password: "Пароль", first_name: "Ім’я", last_name: "Прізвище",
  phone: "Телефон", pin: "PIN-код", name: "Назва", address: "Адреса",
  tariff_uah_kwh: "Тариф", external_id: "Ідентифікатор", value: "Значення",
  nominal_power_w: "Потужність", value_unit: "Одиниця", security_account_no: "Номер договору",
};

function validationText(err) {
  const field = FIELD_NAMES[err.loc?.[err.loc.length - 1]] || err.loc?.[err.loc.length - 1] || "Поле";
  const ctx = err.ctx || {};
  switch (err.type) {
    case "missing": return `${field}: обов’язкове поле`;
    case "string_too_short": return `${field}: мінімум ${ctx.min_length} символів`;
    case "string_too_long": return `${field}: максимум ${ctx.max_length} символів`;
    case "string_pattern_mismatch": return `${field}: неправильний формат`;
    case "greater_than": return `${field}: має бути більше ${ctx.gt}`;
    case "greater_than_equal": return `${field}: має бути не менше ${ctx.ge}`;
    case "less_than_equal": return `${field}: має бути не більше ${ctx.le}`;
    case "value_error": return field === "Email" ? "Email: неправильний формат" : `${field}: некоректне значення`;
    default: return `${field}: некоректне значення`;
  }
}

function errorMessage(data, status) {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map(validationText).join("; ");
  return `Помилка сервера (${status})`;
}

/**
 * Запит до API.
 * body — JSON-тіло; form — дані форми (для входу за стандартом OAuth2);
 * auth — чи додавати токен у заголовок Authorization.
 */
export async function api(path, { method = "GET", body, form, auth = true } = {}) {
  const headers = {};
  let payload;
  if (form) {
    payload = new URLSearchParams(form);
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers["Content-Type"] = "application/json";
  }
  const token = tokenStore.get();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(API_URL + path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, "Сервер недоступний. Перевірте, чи запущено бекенд (uvicorn).");
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // Токен прострочений або недійсний — повідомляємо застосунок, щоб вийти з облікового запису
    if (response.status === 401 && auth) window.dispatchEvent(new Event("auth:expired"));
    throw new ApiError(response.status, errorMessage(data, response.status));
  }
  return data;
}

// Формує рядок параметрів ?a=1&b=2, пропускаючи порожні значення
export function qs(params) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") p.set(k, v);
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}
