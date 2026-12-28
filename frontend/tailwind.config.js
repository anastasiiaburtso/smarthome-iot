/**
 * Tailwind CSS. Кольори задані через CSS-змінні (див. index.css),
 * тому світла й темна теми перемикаються одним класом .dark на <html>.
 */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (prefix) =>
  Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, v(`${prefix}-${n}`)]));

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
      },
      colors: {
        slate: scale("s"),   // нейтральна шкала (текст, рамки, фони)
        brand: scale("b"),   // фіолетовий акцент
        surface: v("surface"), // фон карток
      },
      boxShadow: {
        card: "0 1px 2px rgb(0 0 0 / 0.04), 0 1px 3px rgb(0 0 0 / 0.05)",
        glow: "0 0 0 1px rgb(var(--b-500) / 0.25), 0 8px 24px -6px rgb(var(--b-500) / 0.35)",
      },
      keyframes: {
        "slide-in": { from: { opacity: 0, transform: "translateY(-8px)" }, to: { opacity: 1, transform: "none" } },
        "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
        "pulse-ring": { "0%": { boxShadow: "0 0 0 0 rgb(244 63 94 / .45)" }, "100%": { boxShadow: "0 0 0 12px rgb(244 63 94 / 0)" } },
        "alarm-blink": { "0%": { opacity: 0 }, "15%": { opacity: 1 }, "30%": { opacity: 0.25 }, "45%": { opacity: 1 } },
      },
      animation: {
        "slide-in": "slide-in .2s ease-out",
        "fade-in": "fade-in .15s ease-out",
        "pulse-ring": "pulse-ring 1.4s ease-out infinite",
        "alarm-blink": "alarm-blink .9s ease-out",
      },
    },
  },
  plugins: [],
};
