import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import models  # noqa: F401 — реєструє таблиці в Base
from .database import Base, engine
from .routers import access, admin, auth, devices, energy, events, homes, rooms
from .services.simulator import run_simulator


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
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

# CORS: дозволяємо фронтенду (Vite, порт 5173) звертатися до API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"status": "ok", "message": "SmartHome API працює"}


# Кожен роутер підключається рівно один раз
for module in (auth, homes, rooms, devices, events, energy, access, admin):
    app.include_router(module.router)
