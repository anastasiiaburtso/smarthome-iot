from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Файл БД лежатиме в папці backend: backend/smarthome.db
DB_PATH = Path(__file__).resolve().parent.parent / "smarthome.db"

# engine — «двигун» підключення до БД
# check_same_thread=False потрібен, бо FastAPI обробляє запити в різних потоках
engine = create_engine(
    f"sqlite:///{DB_PATH}",
    connect_args={"check_same_thread": False, "timeout": 15},
)


# SQLite за замовчуванням НЕ перевіряє зовнішні ключі — вмикаємо при кожному підключенні
@event.listens_for(engine, "connect")
def enable_foreign_keys(dbapi_connection, _):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


# Фабрика сесій: сесія = «розмова» з БД в межах одного запиту
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


# Базовий клас, від якого наслідуються всі моделі (таблиці)
class Base(DeclarativeBase):
    pass


# Видає сесію для одного запиту і гарантовано закриває її після нього
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
