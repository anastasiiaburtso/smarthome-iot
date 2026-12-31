"""Заповнення БД демо-даними. УВАГА: видаляє всі наявні дані!
Запуск з папки backend:  python seed.py
"""
import math
import random
from datetime import datetime, timedelta

from app.constants import ROLE_ADMIN, ROLE_FAMILY, ROLE_GUEST, ROLE_OWNER
from app.database import Base, SessionLocal, engine
from datetime import time

from app.models import (Device, DevicePermission, DeviceTelemetry, DeviceType, EventLog,
                        FamilyMember, Guest, Home, Owner, Room, Scenario, ScenarioAction, User)
from app.security import hash_password
from app.services.devices import calc_power, initial_state

random.seed(42)  # однакові дані при кожному запуску
DAYS = 30

# Каталог типів: назва, категорія, номінальна потужність (Вт), одиниця значення
TYPES = [
    ("освітлення", "виконавчий", 12, "%"),
    ("термостат", "виконавчий", 1500, "°C"),
    ("замок", "виконавчий", 3, None),
    ("камера", "виконавчий", 5, None),
    ("розумна розетка", "виконавчий", 2000, None),
    ("датчик диму", "датчик", 0.5, None),
    ("датчик чадного газу", "датчик", 0.5, None),
    ("датчик витоку води", "датчик", 0.5, None),
    ("датчик руху", "датчик", 0.5, None),
    ("датчик відкриття", "датчик", 0.5, None),
    ("датчик клімату", "датчик", 0.5, "%"),  # вологість повітря в приміщенні
]


def make_user(login, password, first, last, role):
    return User(login=login, password_hash=hash_password(password),
                first_name=first, last_name=last, role=role)


def history(device: Device, now: datetime) -> list[DeviceTelemetry]:
    """Погодинні показання за DAYS днів — для графіків та енергоаналітики."""
    t = device.type
    rows, prev_power = [], None
    ts = (now - timedelta(days=DAYS)).replace(minute=0, second=0, microsecond=0)
    while ts < now:
        h = ts.hour
        state, value = initial_state(t)
        power = None
        if t.name == "освітлення":
            if (7 <= h <= 8 or 18 <= h <= 23) and random.random() < 0.8:
                state, value = "увімкнено", float(random.choice([60, 80, 100]))
        elif t.name == "термостат":
            if (h <= 7 or h >= 17) and random.random() < 0.9:
                state, value = "увімкнено", float(random.choice([20, 21, 22]))
                power = round(t.nominal_power_w * random.uniform(0.3, 0.7), 1)  # нагрів циклами
        elif t.name == "розумна розетка":
            if h in (6, 7, 20, 21) and random.random() < 0.85:
                state = "увімкнено"
        elif t.name == "камера":
            state = "увімкнено"
        elif t.name == "датчик клімату":
            # вологість: вища вночі й під час готування, нижча вдень, коли працює опалення
            value = round(46 + 6 * math.sin((h - 3) / 24 * 2 * math.pi) + random.uniform(-2, 2), 1)
        if power is None:
            power = calc_power(t, state, value)
        energy = (prev_power or 0) * 1 / 1000  # E = P · Δt, Δt = 1 год
        rows.append(DeviceTelemetry(device_id=device.device_id, recorded_at=ts, state=state,
                                    value=value, power_w=power, energy_kwh=round(energy, 5)))
        prev_power = power
        ts += timedelta(hours=1)
    return rows


def main():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    types = {n: DeviceType(name=n, category=c, nominal_power_w=p, value_unit=u) for n, c, p, u in TYPES}
    db.add_all(types.values())

    db.add(make_user("admin@smarthome.ua", "admin12345", "Адміністратор", "Платформи", ROLE_ADMIN))
    db.flush()

    owner_user = make_user("owner@demo.ua", "demo12345", "Ірина", "Ткаченко", ROLE_OWNER)
    owner_user.owner = Owner(phone="+380501234567", pin_code_hash=hash_password("1234"))
    db.add(owner_user)
    db.flush()

    flat = Home(owner=owner_user.owner, name="Квартира", address="Львів, вул. Наукова, 7")
    r = {n: Room(name=n) for n in ["Вітальня", "Кухня", "Спальня", "Ванна", "Передпокій"]}
    flat.rooms.extend(r.values())
    dacha = Home(owner=owner_user.owner, name="Дача", address="смт Брюховичі, вул. Лісова, 3")
    # Дача — двоповерховий будинок із цокольним поверхом (для демонстрації поверхів)
    dr = {n: Room(name=n, floor=f) for n, f in [
        ("Котельня", 0), ("Гараж", 0),
        ("Вітальня", 1), ("Кухня", 1), ("Веранда", 1),
        ("Спальня", 2), ("Дитяча", 2), ("Ванна", 2),
    ]}
    dacha.rooms.extend(dr.values())
    db.add_all([flat, dacha])
    db.flush()

    devices = []

    def add(home, room, tname, name, ext, manuf, proto):
        d = Device(home=home, room=room, type=types[tname], name=name,
                   external_id=ext, manufacturer=manuf, protocol=proto)
        db.add(d)
        devices.append(d)
        return d

    lamp = add(flat, r["Вітальня"], "освітлення", "Люстра", "HUE-LR-001", "Philips Hue", "Zigbee")
    thermo = add(flat, r["Вітальня"], "термостат", "Термостат", "TADO-LR-001", "tado°", "Wi-Fi")
    motion = add(flat, r["Вітальня"], "датчик руху", "Датчик руху", "AQ-MOT-001", "Aqara", "Zigbee")
    add(flat, r["Вітальня"], "датчик диму", "Датчик диму", "XM-SMK-001", "Xiaomi", "Zigbee")
    kitchen_light = add(flat, r["Кухня"], "освітлення", "Світло на кухні", "HUE-KT-001", "Philips Hue", "Zigbee")
    boiler = add(flat, r["Кухня"], "розумна розетка", "Розетка (бойлер)", "TPL-PLG-001", "TP-Link", "Wi-Fi")
    add(flat, r["Кухня"], "датчик чадного газу", "Датчик CO", "XM-CO-001", "Xiaomi", "Zigbee")
    night = add(flat, r["Спальня"], "освітлення", "Нічник", "YL-BR-001", "Yeelight", "Wi-Fi")
    add(flat, r["Ванна"], "датчик витоку води", "Датчик протікання", "AQ-WTR-001", "Aqara", "Zigbee")
    lock = add(flat, r["Передпокій"], "замок", "Вхідний замок", "YALE-LCK-001", "Yale", "Z-Wave")
    door = add(flat, r["Передпокій"], "датчик відкриття", "Датчик дверей", "AQ-DOR-001", "Aqara", "Zigbee")
    add(flat, r["Передпокій"], "камера", "Камера біля входу", "EZ-CAM-001", "EZVIZ", "Wi-Fi")
    add(dacha, dr["Вітальня"], "термостат", "Термостат дачі", "TADO-DC-001", "tado°", "Wi-Fi")
    add(dacha, dr["Вітальня"], "освітлення", "Світло дачі", "HUE-DC-001", "Philips Hue", "Zigbee")
    add(dacha, dr["Веранда"], "освітлення", "Світло на веранді", "HUE-DC-002", "Philips Hue", "Zigbee")
    add(dacha, dr["Кухня"], "датчик диму", "Датчик диму (дача)", "AQ-SMK-002", "Aqara", "Zigbee")
    add(dacha, dr["Спальня"], "освітлення", "Світло в спальні", "HUE-DC-003", "Philips Hue", "Zigbee")
    add(dacha, dr["Дитяча"], "освітлення", "Нічник у дитячій", "HUE-DC-004", "Philips Hue", "Zigbee")
    add(dacha, dr["Ванна"], "датчик витоку води", "Датчик протікання (дача)", "AQ-WLK-002", "Aqara", "Zigbee")
    add(dacha, dr["Котельня"], "розумна розетка", "Розетка котла", "TPL-PLG-002", "TP-Link", "Wi-Fi")
    add(dacha, dr["Гараж"], "замок", "Ворота гаража", "YALE-LCK-002", "Yale", "Z-Wave")
    add(dacha, dr["Гараж"], "датчик руху", "Датчик руху (гараж)", "AQ-MOT-002", "Aqara", "Zigbee")
    # Датчики клімату (вологість) — додані останніми, щоб не змінювати номери інших пристроїв
    add(flat, r["Вітальня"], "датчик клімату", "Датчик вологості", "AQ-HUM-001", "Aqara", "Zigbee")
    add(dacha, dr["Вітальня"], "датчик клімату", "Датчик вологості (дача)", "AQ-HUM-002", "Aqara", "Zigbee")
    db.flush()

    now = datetime.now()
    for d in devices:
        db.add_all(history(d, now))

    # Член сім'ї: світло — керування, термостат — лише перегляд
    family = make_user("family@demo.ua", "demo12345", "Андрій", "Ткаченко", ROLE_FAMILY)
    db.add(family)
    db.flush()
    db.add(FamilyMember(user_id=family.user_id, home_id=flat.home_id, relation="чоловік", can_change_mode=True))
    for d in (lamp, kitchen_light, night):
        db.add(DevicePermission(user_id=family.user_id, device_id=d.device_id, can_view=True, can_control=True))
    db.add(DevicePermission(user_id=family.user_id, device_id=thermo.device_id, can_view=True, can_control=False))

    # Гості: один з активним доступом на 3 дні, другий — деактивований (можна знову активувати)
    def guest(login, first, last, purpose, start, end, status, perms):
        u = make_user(login, "demo12345", first, last, ROLE_GUEST)
        db.add(u)
        db.flush()
        db.add(Guest(user_id=u.user_id, home_id=flat.home_id, access_code=f"G{u.user_id:03d}{random.randint(1000, 9999)}",
                     purpose=purpose, valid_from=start, valid_to=end, status=status))
        for d, control in perms:
            db.add(DevicePermission(user_id=u.user_id, device_id=d.device_id, can_view=True, can_control=control))

    guest("guest@demo.ua", "Олена", "Коваль", "Догляд за котом", now - timedelta(hours=2), now + timedelta(days=3), "активний",
          [(lamp, True), (kitchen_light, True), (lock, True), (thermo, False)])
    guest("master@demo.ua", "Ігор", "Мельник", "Ремонт сантехніки", now - timedelta(days=12), now - timedelta(days=11), "скасований",
          [(kitchen_light, True), (lock, True)])

    # Демо-сценарії автоматизації
    def scenario(name, status, trigger, actions, **kw):
        s = Scenario(home_id=flat.home_id, name=name, status=status, trigger_type=trigger,
                     created_at=now - timedelta(days=20), activated_at=now - timedelta(days=20) if status == "активний" else None, **kw)
        s.actions = [ScenarioAction(device_id=d.device_id, step_no=i + 1, action=a, target_value=v, delay_sec=delay)
                     for i, (d, a, v, delay) in enumerate(actions)]
        db.add(s)

    scenario("Нічний режим", "активний", "розклад", [
        (lamp, "вимкнути", None, 0), (kitchen_light, "вимкнути", None, 0),
        (night, "встановити значення", "20", 0), (lock, "замкнути", None, 0), (thermo, "встановити значення", "19", 0),
    ], schedule_time=time(23, 0), schedule_repeat="щодня")
    scenario("Повернення додому", "активний", "подія датчика", [
        (lamp, "увімкнути", None, 0), (thermo, "встановити значення", "21.5", 0), (boiler, "увімкнути", None, 5),
    ], trigger_device_id=door.device_id)
    scenario("Відпустка", "вимкнений", "розклад", [
        (boiler, "вимкнути", None, 0), (thermo, "встановити значення", "16", 0), (lock, "замкнути", None, 0),
    ], schedule_time=time(8, 0), schedule_repeat="щодня")

    db.add_all([
        EventLog(home_id=flat.home_id, user_id=owner_user.user_id, event_type="зміна доступу",
                 occurred_at=now - timedelta(days=10), result="успіх",
                 description="Надано доступ члену сім’ї: Андрій Ткаченко"),
        EventLog(home_id=flat.home_id, device_id=motion.device_id, event_type="інцидент",
                 occurred_at=now - timedelta(days=2), result="успіх", notification_status="доставлено",
                 description="Спрацював датчик руху у вітальні (режим «Немає вдома»)"),
        EventLog(home_id=flat.home_id, device_id=lamp.device_id, user_id=owner_user.user_id,
                 event_type="команда", occurred_at=now - timedelta(hours=5), result="успіх",
                 description="«Люстра»: увімкнути"),
    ])
    db.commit()
    db.close()
    print("Готово. Облікові записи:")
    print("  адмін:      admin@smarthome.ua / admin12345")
    print("  власник:    owner@demo.ua / demo12345 (PIN 1234)")
    print("  член сім’ї: family@demo.ua / demo12345")
    print("  гість:      guest@demo.ua / demo12345 (доступ на 3 дні; master@demo.ua — деактивований)")


if __name__ == "__main__":
    main()
