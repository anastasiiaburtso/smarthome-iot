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
- енергоаналітика: E = Σ P·Δt, вартість, порівняння з попереднім періодом, прогноз на місяць;
- погода за містом будинку (Open-Meteo, без ключа) з порадами;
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
| Адміністратор   | admin@smarthome.ua   | admin12345  |

## Структура бекенду
```
backend/app/
├── main.py          — запуск, CORS, симулятор
├── database.py      — підключення SQLite
├── models.py        — 13 таблиць (ER-модель)
├── schemas.py       — формати запитів/відповідей
├── security.py      — bcrypt, JWT
├── deps.py          — поточний користувач, перевірка прав
├── routers/         — auth, homes, rooms, devices, events, energy, access, admin
└── services/        — devices, simulator, energy, events
```
