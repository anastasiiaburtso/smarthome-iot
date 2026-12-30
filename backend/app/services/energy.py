import calendar
from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy import func, select

from ..models import Device, DeviceTelemetry, Home


def r(x, n=2):
    return round(x, n) if x is not None else None


def energy_report(db, home: Home, days: int) -> dict:
    """Енергія E = Σ P·Δt (суми energy_kwh), вартість C = E · тариф, розбивки за днями/пристроями/кімнатами."""
    date_to = datetime.now()
    date_from = date_to.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days - 1)

    day = func.date(DeviceTelemetry.recorded_at)
    rows = db.execute(
        select(DeviceTelemetry.device_id, day, func.sum(DeviceTelemetry.energy_kwh))
        .join(Device, Device.device_id == DeviceTelemetry.device_id)
        .where(Device.home_id == home.home_id, DeviceTelemetry.recorded_at >= date_from)
        .group_by(DeviceTelemetry.device_id, day)
    ).all()

    tariff = home.tariff_uah_kwh
    by_day, by_device = defaultdict(float), defaultdict(float)
    for device_id, d, kwh in rows:
        by_day[d] += kwh or 0
        by_device[device_id] += kwh or 0
    total = sum(by_device.values())

    def share(x):
        return round(x / total * 100, 1) if total else 0.0

    day_items = []
    for i in range(days):  # усі дні періоду, навіть із нулем
        d = (date_from + timedelta(days=i)).date().isoformat()
        day_items.append({"date": d, "kwh": round(by_day[d], 3), "cost_uah": round(by_day[d] * tariff, 2)})

    devices = {d.device_id: d for d in home.devices}
    device_items = sorted(
        [{"device_id": i, "name": devices[i].name, "room_name": devices[i].room.name,
          "kwh": round(k, 3), "cost_uah": round(k * tariff, 2), "share_pct": share(k)}
         for i, k in by_device.items() if i in devices],
        key=lambda x: -x["kwh"])

    rooms = defaultdict(float)
    for item in device_items:
        rooms[item["room_name"]] += item["kwh"]
    room_items = sorted([{"room_name": n, "kwh": round(k, 3), "share_pct": share(k)} for n, k in rooms.items()],
                        key=lambda x: -x["kwh"])

    # Середнє за добу рахуємо лише за ПОВНІ дні: сьогоднішній день ще не закінчився
    # і занизив би середнє та прогноз. Якщо повних днів у періоді немає (days = 1) — беремо те, що є.
    full_days = day_items[:-1] or day_items
    avg_daily = sum(d["kwh"] for d in full_days) / len(full_days)

    # Попередній період такої самої тривалості — для порівняння середнього за добу (Δ, %)
    prev_from = date_from - timedelta(days=days)
    prev_total, prev_days = db.execute(
        select(func.sum(DeviceTelemetry.energy_kwh), func.count(func.distinct(func.date(DeviceTelemetry.recorded_at))))
        .join(Device, Device.device_id == DeviceTelemetry.device_id)
        .where(Device.home_id == home.home_id, DeviceTelemetry.recorded_at >= prev_from,
               DeviceTelemetry.recorded_at < date_from)
    ).one()
    prev_total = prev_total or 0.0
    prev_avg = prev_total / days
    # Порівнюємо, лише якщо даних за попередній період достатньо (хоча б половина днів)
    change_pct = round((avg_daily - prev_avg) / prev_avg * 100, 1) if prev_avg and prev_days >= days / 2 else None

    # Прогноз на поточний місяць: середнє за повну добу × кількість днів у місяці
    days_in_month = calendar.monthrange(date_to.year, date_to.month)[1]
    forecast_kwh = avg_daily * days_in_month

    return {
        "prev_total_kwh": round(prev_total, 3), "change_pct": change_pct, "full_days": len(full_days),
        "forecast_month_kwh": round(forecast_kwh, 1), "forecast_month_cost_uah": round(forecast_kwh * tariff, 2),
        "date_from": date_from, "date_to": date_to, "tariff_uah_kwh": tariff,
        "total_kwh": round(total, 3), "cost_uah": round(total * tariff, 2),
        "avg_daily_kwh": round(avg_daily, 3),
        "max_day": max(full_days, key=lambda x: x["kwh"]) if full_days else None,
        "min_day": min(full_days, key=lambda x: x["kwh"]) if full_days else None,
        "by_day": day_items, "by_device": device_items, "by_room": room_items,
    }


def device_stats(db, device_id: int, hours: int) -> dict:
    """Мінімум, максимум, середнє значення та потужності за період + енергія."""
    T = DeviceTelemetry
    since = datetime.now() - timedelta(hours=hours)
    row = db.execute(
        select(func.count(), func.sum(T.energy_kwh),
               func.min(T.value), func.max(T.value), func.avg(T.value),
               func.min(T.power_w), func.max(T.power_w), func.avg(T.power_w))
        .where(T.device_id == device_id, T.recorded_at >= since)
    ).one()
    return {
        "hours": hours, "samples": row[0], "energy_kwh": r(row[1] or 0, 4),
        "min_value": r(row[2]), "max_value": r(row[3]), "avg_value": r(row[4]),
        "min_power_w": r(row[5]), "max_power_w": r(row[6]), "avg_power_w": r(row[7]),
    }
