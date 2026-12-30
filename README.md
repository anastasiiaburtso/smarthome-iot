# SmartHome IoT MS — веборієнтована система управління розумним будинком

Курсова робота з дисципліни «Вебтехнології та розробка вебзастосувань», НУ «Львівська політехніка», група ОІ-32.

## Склад
| Частина   | Технології                                                        | Папка       |
|-----------|-------------------------------------------------------------------|-------------|
| Бекенд    | Python 3.12, FastAPI, SQLAlchemy, SQLite, JWT (PyJWT), bcrypt     | `backend/`  |
| Фронтенд  | React 19, Vite 7, React Router, Tailwind CSS 3, Recharts, Lucide  | `frontend/` |
| БД        | SQLite (файл `backend/smarthome.db`, створюється автоматично)     |             |

## Можливості
- кабінет власника, члена сім’ї, гостя та адміністратора (JWT, ролі, права на пристрої);
- будинки, кімнати, пристрої, телеметрія, симулятор датчиків;
- режими «Вдома / Немає вдома / Охорона» (PIN), тривоги з підтвердженням («Скинути»), банер з почерговим показом тривог;
- сценарії автоматизації: за розкладом, за подією датчика, вручну; кроки з затримкою;
- енергоаналітика: E = Σ P·Δt, вартість, порівняння з попереднім періодом, прогноз на місяць (за повними днями);
- погода за містом будинку (Open-Meteo, без ключа) з порадами; вологість у приміщенні (датчик клімату);
- гостьовий доступ: термін від 5 хвилин до року, деактивація без видалення та повторна активація;
- ізометричний план будинку з поверхами (перемикання поверхів, обертання на 360°);
- журнал подій, світла й темна теми.

## Вимоги
- Python 3.12 (python.org)
- Node.js 20.19+ або 22+ (nodejs.org, версія LTS)
- Будь-який сучасний браузер (Chrome, Firefox, Safari, Edge)

## Запуск
### 1. Бекенд (термінал №1)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python seed.py                     # демо-дані (видаляє наявні дані!)
uvicorn app.main:app --reload
```
API: http://127.0.0.1:8000, документація Swagger: http://127.0.0.1:8000/docs

### 2. Фронтенд (термінал №2)
```bash
cd frontend
npm install
npm run dev
```
Застосунок: http://127.0.0.1:5173

## Демо-облікові записи (після `python seed.py`)
| Роль            | Email                | Пароль      |
|-----------------|----------------------|-------------|
| Власник         | owner@demo.ua        | demo12345 (PIN охорони 1234) |
| Член сім’ї      | family@demo.ua       | demo12345   |
| Гість           | guest@demo.ua        | demo12345 (доступ на 3 дні; master@demo.ua — деактивований) |
| Адміністратор   | admin@smarthome.ua   | admin12345  |

## Структура бекенду
```
backend/
├── requirements.txt — залежності Python
├── seed.py          — демо-дані (видаляє наявні дані!)
└── app/
    ├── main.py          — запуск, CORS, міграція, симулятор і планувальник
    ├── database.py      — підключення SQLite
    ├── models.py        — 13 таблиць (ER-модель)
    ├── schemas.py       — формати запитів/відповідей (Pydantic)
    ├── security.py      — bcrypt, JWT
    ├── constants.py     — ролі користувачів
    ├── deps.py          — поточний користувач, перевірка прав
    ├── routers/         — auth, homes, rooms, devices, scenarios, events, energy, access, guests, admin
    └── services/        — devices, simulator, scenarios, energy, events, guests
```

## Структура фронтенду
```
frontend/src/
├── main.jsx, App.jsx — точка входу, маршрути
├── lib/              — api, auth, home, theme, format, weather, scenarios, floors, duration
├── components/       — Layout, HousePlan, DeviceTile, AlarmCenter, WeatherCard, GuestsPanel, ui …
└── pages/            — Landing, Login, Register, Dashboard, Rooms, Devices, DeviceDetail,
                        Scenarios, Energy, Events, Access, Settings, Admin, NewHome
```

## Перенесення на інший комп’ютер
1. Скопіювати папку проєкту **без** `backend/.venv`, `frontend/node_modules`, `frontend/dist` і `backend/smarthome.db`
   (їх відновлюють команди нижче).
2. Встановити Python 3.12 і Node.js (див. «Вимоги»).
3. Виконати кроки розділу «Запуск»: `pip install -r requirements.txt` підтягує бібліотеки бекенду,
   `npm install` — бібліотеки фронтенду (за `package-lock.json`).

## Примітки
- Погода береться з відкритого сервісу Open-Meteo, тому потрібен інтернет. Без нього картка показує
  «Погода недоступна», решта застосунку працює.
- Розгорнута версія на Render (безкоштовний план) зберігає SQLite у тимчасовій файловій системі:
  після перезапуску сервісу база створюється заново з демо-даними (`AUTO_SEED=1`). Дані на хостингу — демонстраційні.
- Під час `npm run build` Vite попереджає про розмір бандла (~950 КБ, ~280 КБ у gzip) — це не помилка.
