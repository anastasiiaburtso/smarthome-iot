import os
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

# Секретний ключ для підпису токенів: на сервері береться зі змінної оточення SECRET_KEY
SECRET_KEY = os.environ.get("SECRET_KEY", "smarthome-local-development-secret-key-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 8 * 60  # токен діє 8 годин


def hash_password(password: str) -> str:
    # bcrypt приймає максимум 72 байти, тому обрізаємо (кирилиця = 2 байти на літеру)
    return bcrypt.hashpw(password.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode()[:72], password_hash.encode())


def create_access_token(user_id: int, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MINUTES)
    payload = {"sub": str(user_id), "role": role, "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    # Кидає помилку, якщо підпис невірний або термін дії минув
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
