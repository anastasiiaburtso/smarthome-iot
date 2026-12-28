import { createContext, useContext, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

// Тема інтерфейсу: світла (за замовчуванням) або темна. Вибір зберігається в localStorage
const ThemeContext = createContext(null);
const KEY = "smarthome_theme";

function initialTheme() {
  try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch { return "light"; }
}

// Кольори графіків (Recharts малює SVG і не бачить CSS-змінних, тож передаємо готові значення)
const CHART = {
  light: { primary: "#7c3aed", secondary: "#f59e0b", grid: "#e4e4e7", axis: "#71717a", fillFrom: "#7c3aed" },
  dark: { primary: "#a78bfa", secondary: "#fbbf24", grid: "#2b2740", axis: "#928daa", fillFrom: "#8b5cf6" },
};

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try { localStorage.setItem(KEY, theme); } catch { /* ignore */ }
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "dark" ? "light" : "dark"));
  // Стиль спливаючої підказки графіка під поточну тему
  const tooltipStyle = {
    background: theme === "dark" ? "#1a1726" : "#ffffff",
    border: `1px solid ${CHART[theme].grid}`,
    borderRadius: 12,
    color: theme === "dark" ? "#f4f3fa" : "#18181b",
  };
  return <ThemeContext.Provider value={{ theme, toggle, chart: CHART[theme], tooltipStyle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

export function ThemeToggle({ className = "" }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      onClick={toggle}
      title={dark ? "Світла тема" : "Темна тема"}
      aria-label="Перемкнути тему"
      className={`rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 ${className}`}
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
