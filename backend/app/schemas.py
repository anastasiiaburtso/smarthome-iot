from pydantic import BaseModel, ConfigDict, EmailStr, Field


# Дані форми реєстрації власника. Pydantic автоматично перевіряє формат
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=64)
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    phone: str = Field(pattern=r"^\+?\d{10,15}$")  # +380XXXXXXXXX
    pin: str = Field(pattern=r"^\d{4,6}$")          # 4–6 цифр


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # дозволяє створити з об'єкта БД

    user_id: int
    login: str
    first_name: str
    last_name: str
    role: str
    is_active: bool