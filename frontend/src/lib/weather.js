// Погода з відкритого сервісу Open-Meteo (без ключа API): місто беремо з адреси будинку

const CODES = {
  0: ["Ясно", "sun"], 1: ["Переважно ясно", "sun"], 2: ["Мінлива хмарність", "cloud-sun"], 3: ["Хмарно", "cloud"],
  45: ["Туман", "fog"], 48: ["Туман з інеєм", "fog"],
  51: ["Мряка", "drizzle"], 53: ["Мряка", "drizzle"], 55: ["Сильна мряка", "drizzle"], 56: ["Крижана мряка", "drizzle"], 57: ["Крижана мряка", "drizzle"],
  61: ["Невеликий дощ", "rain"], 63: ["Дощ", "rain"], 65: ["Сильний дощ", "rain"], 66: ["Крижаний дощ", "rain"], 67: ["Крижаний дощ", "rain"],
  71: ["Невеликий сніг", "snow"], 73: ["Сніг", "snow"], 75: ["Сильний сніг", "snow"], 77: ["Снігова крупа", "snow"],
  80: ["Злива", "rain"], 81: ["Злива", "rain"], 82: ["Сильна злива", "rain"], 85: ["Снігопад", "snow"], 86: ["Сильний снігопад", "snow"],
  95: ["Гроза", "storm"], 96: ["Гроза з градом", "storm"], 99: ["Гроза з градом", "storm"],
};

// «смт Брюховичі, вул. Лісова, 3» → «Брюховичі»
export function cityFromAddress(address = "") {
  return address.split(",")[0].replace(/^(м\.|місто|смт|с\.|село)\s*/i, "").trim();
}

const cacheKey = (city) => `smarthome_weather_${city}`;

export async function getWeather(address) {
  const city = cityFromAddress(address);
  if (!city) throw new Error("У адресі будинку не вказано місто");

  try { // кеш на 15 хвилин, щоб не робити зайвих запитів
    const cached = JSON.parse(sessionStorage.getItem(cacheKey(city)) || "null");
    if (cached && Date.now() - cached.at < 15 * 60 * 1000) return cached.data;
  } catch { /* ignore */ }

  // Без інтернету fetch кидає англомовне «Failed to fetch» — замінюємо зрозумілим повідомленням
  const load = (url) => fetch(url).then((r) => r.json()).catch(() => { throw new Error("немає з’єднання із сервісом погоди"); });
  const geo = await load(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=uk`);
  const place = geo.results?.[0];
  if (!place) throw new Error(`Місто «${city}» не знайдено`);

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}`
    + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto";
  const forecast = await load(url);
  const cur = forecast.current;
  const [text, icon] = CODES[cur.weather_code] || ["—", "cloud"];
  const data = {
    city: place.name, temperature: cur.temperature_2m, feelsLike: cur.apparent_temperature,
    humidity: cur.relative_humidity_2m, wind: cur.wind_speed_10m, text, icon,
  };
  try { sessionStorage.setItem(cacheKey(city), JSON.stringify({ at: Date.now(), data })); } catch { /* ignore */ }
  return data;
}

// Порада залежно від погоди (зв’язок погоди з керуванням будинком)
export function weatherAdvice(w, devices = []) {
  if (!w) return null;
  const thermos = devices.filter((d) => d.type_name === "термостат" && d.actions.includes("увімкнути"));
  const heatingOff = thermos.filter((d) => d.state !== "увімкнено");
  if (w.temperature <= 3 && heatingOff.length) {
    return { text: `На вулиці ${Math.round(w.temperature)}° — увімкнути обігрів?`, action: "увімкнути", devices: heatingOff };
  }
  if (w.temperature >= 18) {
    const heatingOn = thermos.filter((d) => d.state === "увімкнено");
    if (heatingOn.length) return { text: `На вулиці тепло (${Math.round(w.temperature)}°) — вимкнути обігрів і зекономити?`, action: "вимкнути", devices: heatingOn };
  }
  if (["rain", "storm", "snow"].includes(w.icon)) return { text: `${w.text}: перевірте, чи зачинені вікна та двері` };
  return null;
}
