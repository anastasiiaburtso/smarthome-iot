from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import models  # імпорт потрібен, щоб Base «побачив» усі таблиці
from .database import Base, engine
from .routers import auth, homes, rooms
from .routers import auth, devices, homes, rooms


# lifespan: код до yield виконується при старті сервера, після yield — при зупинці
@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)  # створює таблиці, яких ще немає
    yield


app = FastAPI(title="SmartHome IoT MS", lifespan=lifespan)


@app.get("/")
def root():
    return {"status": "ok", "message": "SmartHome API працює"}


app.include_router(auth.router)
app.include_router(auth.router)
app.include_router(homes.router)
app.include_router(rooms.router)
app.include_router(devices.router)