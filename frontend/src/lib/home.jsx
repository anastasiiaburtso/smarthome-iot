import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api.js";

// Контекст будинку: список доступних будинків і поточний вибраний будинок
const HomeContext = createContext(null);
const HOME_KEY = "smarthome_home_id";

function savedHomeId() {
  try { return Number(localStorage.getItem(HOME_KEY)) || null; } catch { return null; }
}

export function HomeProvider({ children }) {
  const [homes, setHomes] = useState([]);
  const [homeId, setHomeId] = useState(savedHomeId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const list = await api("/api/homes");
      setHomes(list);
      // Якщо збережений будинок недоступний — беремо перший зі списку
      setHomeId((prev) => (list.some((h) => h.home_id === prev) ? prev : list[0]?.home_id ?? null));
      setError("");
      return list;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    if (homeId) {
      try { localStorage.setItem(HOME_KEY, String(homeId)); } catch { /* ignore */ }
    }
  }, [homeId]);

  const home = homes.find((h) => h.home_id === homeId) || null;

  // Оновлює один будинок у списку після зміни (режим, назва, тариф)
  const updateHome = (updated) =>
    setHomes((list) => list.map((h) => (h.home_id === updated.home_id ? updated : h)));

  return (
    <HomeContext.Provider value={{ homes, home, homeId, selectHome: setHomeId, reload, updateHome, loading, error }}>
      {children}
    </HomeContext.Provider>
  );
}

export const useHome = () => useContext(HomeContext);
