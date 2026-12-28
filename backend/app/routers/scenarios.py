from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..constants import ROLE_FAMILY, ROLE_OWNER
from ..database import get_db
from ..deps import get_accessible_home, get_current_user, get_owned_home
from ..models import Device, Scenario, ScenarioAction, User
from ..schemas import ScenarioActionOut, ScenarioIn, ScenarioOut, ScenarioRunOut, ScenarioStatusIn
from ..services.devices import VALUE_LIMITS, allowed_actions
from ..services.events import log_event
from ..services.scenarios import run_scenario

router = APIRouter(tags=["Сценарії"])


def scenario_out(db: Session, s: Scenario) -> ScenarioOut:
    trigger = db.get(Device, s.trigger_device_id) if s.trigger_device_id else None
    actions = []
    for a in s.actions:
        d = db.get(Device, a.device_id)
        actions.append(ScenarioActionOut(
            step_no=a.step_no, device_id=a.device_id, device_name=d.name if d else "—", action=a.action,
            target_value=float(a.target_value) if a.target_value not in (None, "") else None, delay_sec=a.delay_sec))
    return ScenarioOut(
        scenario_id=s.scenario_id, home_id=s.home_id, name=s.name, status=s.status, trigger_type=s.trigger_type,
        schedule_time=s.schedule_time, schedule_repeat=s.schedule_repeat, trigger_device_id=s.trigger_device_id,
        trigger_device_name=trigger.name if trigger else None, created_at=s.created_at,
        activated_at=s.activated_at, actions=actions)


def validate(db: Session, home_id: int, data: ScenarioIn):
    """Перевірка сценарію: тригер, пристрої та дії мають бути коректними."""
    error = lambda msg: HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, msg)  # noqa: E731
    if data.trigger_type == "розклад" and (data.schedule_time is None or data.schedule_repeat is None):
        raise error("Для розкладу вкажіть час і повторення")
    if data.trigger_type == "подія датчика":
        sensor = db.get(Device, data.trigger_device_id) if data.trigger_device_id else None
        if sensor is None or sensor.home_id != home_id or sensor.type.category != "датчик":
            raise error("Оберіть датчик цього будинку як тригер")
    seen = set()
    for a in data.actions:
        d = db.get(Device, a.device_id)
        if d is None or d.home_id != home_id:
            raise error("Пристрій не належить будинку")
        if a.device_id in seen:
            raise error(f"Пристрій «{d.name}» використано двічі — одна дія на пристрій")
        seen.add(a.device_id)
        if a.action not in allowed_actions(d.type):
            raise error(f"«{d.name}»: дія «{a.action}» недоступна")
        if a.action == "встановити значення":
            low, high = VALUE_LIMITS[d.type.value_unit]
            if a.target_value is None or not low <= a.target_value <= high:
                raise error(f"«{d.name}»: значення від {low} до {high} {d.type.value_unit}")


def apply_data(s: Scenario, data: ScenarioIn):
    s.name = data.name.strip()
    s.trigger_type = data.trigger_type
    s.schedule_time = data.schedule_time if data.trigger_type == "розклад" else None
    s.schedule_repeat = data.schedule_repeat if data.trigger_type == "розклад" else None
    s.trigger_device_id = data.trigger_device_id if data.trigger_type == "подія датчика" else None
    if data.status == "активний" and s.status != "активний":
        s.activated_at = datetime.now()
    s.status = data.status
    s.actions = [ScenarioAction(device_id=a.device_id, step_no=i + 1, action=a.action,
                                target_value=None if a.target_value is None else f"{a.target_value:g}",
                                delay_sec=a.delay_sec)
                 for i, a in enumerate(data.actions)]


def get_scenario(db: Session, scenario_id: int, user: User, owner: bool = True) -> Scenario:
    s = db.get(Scenario, scenario_id)
    if s is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Сценарій не знайдено")
    (get_owned_home if owner else get_accessible_home)(db, s.home_id, user)
    return s


@router.get("/api/homes/{home_id}/scenarios", response_model=list[ScenarioOut])
def list_scenarios(home_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_accessible_home(db, home_id, user)
    if user.role not in (ROLE_OWNER, ROLE_FAMILY):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Недоступно для гостя")
    items = db.scalars(select(Scenario).where(Scenario.home_id == home_id).order_by(Scenario.scenario_id)).all()
    return [scenario_out(db, s) for s in items]


@router.post("/api/homes/{home_id}/scenarios", response_model=ScenarioOut, status_code=status.HTTP_201_CREATED)
def create_scenario(home_id: int, data: ScenarioIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    validate(db, home_id, data)
    s = Scenario(home_id=home_id, name=data.name, trigger_type=data.trigger_type, status="чернетка")
    apply_data(s, data)
    db.add(s)
    db.flush()
    log_event(db, home_id, "виконання сценарію", f"Створено сценарій «{s.name}»", user_id=user.user_id)
    db.commit()
    return scenario_out(db, s)


@router.put("/api/scenarios/{scenario_id}", response_model=ScenarioOut)
def update_scenario(scenario_id: int, data: ScenarioIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = get_scenario(db, scenario_id, user)
    validate(db, s.home_id, data)
    s.actions.clear()
    db.flush()  # спершу видаляємо старі дії (складений ключ scenario_id + device_id)
    apply_data(s, data)
    db.commit()
    return scenario_out(db, s)


@router.patch("/api/scenarios/{scenario_id}/status", response_model=ScenarioOut)
def set_status(scenario_id: int, data: ScenarioStatusIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = get_scenario(db, scenario_id, user)
    if data.status == "активний" and s.status != "активний":
        s.activated_at = datetime.now()
    s.status = data.status
    db.commit()
    return scenario_out(db, s)


@router.delete("/api/scenarios/{scenario_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scenario(scenario_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = get_scenario(db, scenario_id, user)
    log_event(db, s.home_id, "виконання сценарію", f"Видалено сценарій «{s.name}»", user_id=user.user_id)
    db.delete(s)
    db.commit()


@router.post("/api/scenarios/{scenario_id}/run", response_model=ScenarioRunOut)
def run(scenario_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Ручний запуск (власник або член сім'ї)."""
    s = get_scenario(db, scenario_id, user, owner=False)
    if user.role not in (ROLE_OWNER, ROLE_FAMILY):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Недоступно")
    result = run_scenario(db, s, "вручну", user=user)
    db.commit()
    return result
