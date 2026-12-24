import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, tokenStore } from "./api.js";

// Контекст авторизації: хто увійшов і функції входу/реєстрації/виходу
const AuthContext = createContext(null);

export const ROLES = {
  OWNER: "власник",
  FAMILY: "член сім’ї",
  GUEST: "гість",
  ADMIN: "адміністратор",
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Завантажує профіль за збереженим токеном (GET /api/auth/me)
  const loadMe = useCallback(async () => {
    if (!tokenStore.get()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await api("/api/auth/me");
      setUser(me);
      return me;
    } catch {
      tokenStore.clear();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMe(); }, [loadMe]);

  // Якщо будь-який запит отримав 401 — виходимо
  useEffect(() => {
    const onExpired = () => { tokenStore.clear(); setUser(null); };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  const login = async (email, password) => {
    const t = await api("/api/auth/login", {
      method: "POST", form: { username: email, password }, auth: false,
    });
    tokenStore.set(t.access_token);
    return loadMe();
  };

  const register = async (data) => {
    const t = await api("/api/auth/register", { method: "POST", body: data, auth: false });
    tokenStore.set(t.access_token);
    return loadMe();
  };

  const logout = () => {
    tokenStore.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

// Куди вести користувача після входу залежно від ролі
export const homePathFor = (user) => (user?.role === ROLES.ADMIN ? "/admin" : "/app");
