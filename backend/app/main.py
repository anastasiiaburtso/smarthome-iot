import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy import func, select

from . import models  # noqa: F401 — реєструє таблиці в Base
from .database import Base, SessionLocal, engine
from .routers import access, admin, auth, devices, energy, events, guests, homes, rooms, scenarios
from .services.simulator import run_simulator


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    # Проста міграція старої БД: room.floor (усі кімнати — 1 поверх) і guest.can_arm (без дозволу)
    with engine.begin() as conn:
        columns = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(room)")]
        if "floor" not in columns:
            conn.exec_driver_sql("ALTER TABLE room ADD COLUMN floor SMALLINT NOT NULL DEFAULT 1")
        guest_columns = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(guest)")]
        if guest_columns and "can_arm" not in guest_columns:
            conn.exec_driver_sql("ALTER TABLE guest ADD COLUMN can_arm BOOLEAN NOT NULL DEFAULT 0")
    # На хостингу диск очищається після перезапуску: якщо БД порожня — заповнюємо демо-даними
    if os.environ.get("AUTO_SEED") == "1":
        with SessionLocal() as db:
            empty = db.scalar(select(func.count()).select_from(models.User)) == 0
        if empty:
            import seed  # backend/seed.py
            seed.main()
    stop = asyncio.Event()
    task = asyncio.create_task(run_simulator(stop))  # симулятор стартує разом із сервером
    yield
    stop.set()
    await task


app = FastAPI(
    title="SmartHome IoT MS",
    lifespan=lifespan,
    swagger_ui_parameters={"persistAuthorization": True},  # Swagger не забуває токен
)

# CORS: дозволяємо фронтенду звертатися до API — локально (Vite, порт 5173)
# і з розміщеної версії (*.onrender.com або адреса зі змінної FRONTEND_URL)
extra_origins = [o.strip() for o in os.environ.get("FRONTEND_URL", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", *extra_origins],
    allow_origin_regex=r"https://[a-z0-9-]+\.onrender\.com",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"status": "ok", "message": "SmartHome API працює"}


# Кожен роутер підключається рівно один раз
for module in (auth, homes, rooms, devices, scenarios, events, energy, access, guests, admin):
    app.include_router(module.router)
