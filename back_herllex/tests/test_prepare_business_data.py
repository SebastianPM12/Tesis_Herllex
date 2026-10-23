from sqlalchemy import func, select

from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.user import User
from conftest import TestingSessionLocal
from prepare_business_data import (
    C_AND_C_NAME,
    HERLLES_NAME,
    MOS_NAME,
    PRODUCTS,
    seed_confirmed_business_data,
)


def test_business_data_seed_is_idempotent_and_preserves_existing_data():
    with TestingSessionLocal() as db:
        before_users = db.scalar(select(func.count()).select_from(User))
        seed_confirmed_business_data(db)
        db.commit()
        seed_confirmed_business_data(db)
        db.commit()

        clients = {client.razon_social: client for client in db.scalars(select(Client))}
        systems = {system.nombre: system for system in db.scalars(select(System))}
        links = {(link.cliente_id, link.sistema_id): link for link in db.scalars(select(ClientSystem))}

        assert set(clients) == {"Andes Motors S.A.C.", C_AND_C_NAME, MOS_NAME, HERLLES_NAME}
        assert set(systems) == {"Sistema Automotriz", *PRODUCTS}
        expected = {
            (C_AND_C_NAME, "OptyFab ERP"),
            (MOS_NAME, "ECOSISTEMA HERLLES"),
            (MOS_NAME, "OASIS"),
            *((HERLLES_NAME, product) for product in PRODUCTS),
        }
        actual = {
            (client_name, system_name)
            for client_name, client in clients.items()
            for system_name, system in systems.items()
            if (client.id, system.id) in links
        }
        assert expected.issubset(actual)
        assert len(links) == 7
        assert all(links[(clients[name].id, systems[product].id)].activo for name, product in expected)
        assert db.scalar(select(func.count()).select_from(User)) == before_users
