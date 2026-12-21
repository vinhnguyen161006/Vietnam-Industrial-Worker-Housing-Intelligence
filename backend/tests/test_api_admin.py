import time

import jwt
import pytest

from app.core.config import Settings, get_settings
from app.main import app

PREFIX = "/api/v1"
SECRET = "test-secret-with-enough-length-for-hs256"
ADMIN = "admin@example.com"
MARKER = "ZZ Admin Test"
HEADER = "name,category,subtype,lat,lng\n"
GOOD_POINT = "10.95,106.85"


def token(email: str) -> dict[str, str]:
    payload = {"sub": "1", "email": email, "name": "Test", "picture": None, "exp": int(time.time()) + 3600}
    return {"Authorization": f"Bearer {jwt.encode(payload, SECRET, algorithm='HS256')}"}


@pytest.fixture(autouse=True)
def configured(client):
    app.dependency_overrides[get_settings] = lambda: Settings(jwt_secret=SECRET, google_client_id="x", admin_emails=ADMIN)
    yield
    app.dependency_overrides.pop(get_settings, None)


@pytest.fixture
def database(database_engine):
    yield database_engine
    with database_engine.begin() as connection:
        connection.exec_driver_sql("DELETE FROM pois WHERE name LIKE %s", (f"{MARKER}%",))
        connection.exec_driver_sql("DELETE FROM companies WHERE name LIKE %s", (f"{MARKER}%",))
        connection.exec_driver_sql("DELETE FROM etl_runs WHERE file_name LIKE %s", ("admin-test%",))
        connection.exec_driver_sql(
            "DELETE FROM data_sources WHERE publisher = 'Administrator upload' "
            "AND id NOT IN (SELECT source_id FROM pois UNION SELECT source_id FROM companies UNION SELECT population_source_id FROM communes WHERE population_source_id IS NOT NULL)"
        )


def count(engine, table: str) -> int:
    with engine.connect() as connection:
        return connection.exec_driver_sql(f"SELECT count(*) FROM {table}").scalar_one()


def upload(client, body: str, mode: str = "preview", dataset: str = "pois", name: str = "admin-test.csv", email: str = ADMIN):
    return client.post(
        f"{PREFIX}/datasets/import",
        params={"dataset": dataset, "mode": mode, "file_name": name},
        content=body.encode("utf-8"),
        headers={**token(email), "Content-Type": "application/octet-stream"},
    )


def test_admin_endpoints_need_sign_in_and_admin(client, database):
    assert client.post(f"{PREFIX}/datasets/import", params={"dataset": "pois", "file_name": "a.csv"}, content=b"x").status_code == 401
    assert upload(client, HEADER, email="someone@example.com").status_code == 403
    assert client.delete(f"{PREFIX}/pois/1").status_code == 401
    assert client.post(f"{PREFIX}/pois/1/verify", headers=token("someone@example.com")).status_code == 403


def test_preview_reports_and_writes_nothing(client, database):
    before = count(database, "pois")
    body = HEADER + f"{MARKER} cafe,food,cafe,{GOOD_POINT}\n"
    report = upload(client, body).json()
    assert report["rows_total"] == 1 and report["rows_ok"] == 1 and report["rows_failed"] == 0
    assert report["committed"] is False and report["sample"][0]["name"] == f"{MARKER} cafe"
    assert count(database, "pois") == before


def test_preview_lists_every_kind_of_error(client, database):
    body = (
        HEADER
        + f",food,cafe,{GOOD_POINT}\n"
        + f"{MARKER} bad category,shop,cafe,{GOOD_POINT}\n"
        + f"{MARKER} outside,food,cafe,21.0,105.8\n"
        + f"{MARKER} nocoord,food,cafe,abc,106.85\n"
        + f"{MARKER} twin,food,cafe,{GOOD_POINT}\n"
        + f"{MARKER} twin,food,cafe,{GOOD_POINT}\n"
    )
    report = upload(client, body).json()
    fields = {(issue["row"], issue["field"]) for issue in report["errors"]}
    assert (2, "name") in fields and (3, "category") in fields and (4, "lat/lng") in fields and (5, "lat/lng") in fields and (7, "name") in fields
    assert report["rows_failed"] == 5 and report["rows_ok"] == 1


def test_commit_with_errors_writes_nothing_and_logs_failure(client, database):
    before = count(database, "pois")
    body = HEADER + f"{MARKER} good,food,cafe,{GOOD_POINT}\n{MARKER} bad,shop,cafe,{GOOD_POINT}\n"
    report = upload(client, body, mode="commit").json()
    assert report["committed"] is False
    assert count(database, "pois") == before
    history = client.get(f"{PREFIX}/datasets/pois/history").json()
    assert history[0]["status"] == "failed" and history[0]["user_email"] == ADMIN


def test_commit_valid_file_adds_rows_and_survives_edit_flow(client, database):
    before = count(database, "pois")
    report = upload(client, HEADER + f"{MARKER} commit,food,cafe,{GOOD_POINT}\n", mode="commit").json()
    assert report["committed"] is True and count(database, "pois") == before + 1
    found = client.get(f"{PREFIX}/pois", params={"q": f"{MARKER} commit"}).json()["items"][0]
    assert found["commune_code"] and found["edited_at"]
    headers = token(ADMIN)
    patched = client.patch(f"{PREFIX}/pois/{found['id']}", json={"name": f"{MARKER} renamed", "category": "commercial"}, headers=headers).json()
    assert patched["name"] == f"{MARKER} renamed" and patched["category"] == "commercial"
    verified = client.post(f"{PREFIX}/pois/{found['id']}/verify", headers=headers).json()
    assert verified["verified_at"]
    assert client.patch(f"{PREFIX}/pois/{found['id']}", json={"latitude": 10.9}, headers=headers).status_code == 422
    assert client.delete(f"{PREFIX}/pois/{found['id']}", headers=headers).status_code == 204
    assert client.get(f"{PREFIX}/pois/{found['id']}").status_code == 404


def test_company_upload_classifies_industry(client, database):
    body = "name,industry,lat,lng\n" + f"{MARKER} Garment,Sản xuất may mặc,{GOOD_POINT}\n"
    report = upload(client, body, mode="commit", dataset="companies").json()
    assert report["committed"] is True
    item = client.get(f"{PREFIX}/companies", params={"q": f"{MARKER} Garment"}).json()["items"][0]
    assert item["origin"] == "admin" and item["industry_code"] == "manufacturing" and item["location_type"] == "unknown"


def test_upload_rejects_bad_files(client, database):
    assert upload(client, "x", name="data.txt").status_code == 422
    assert upload(client, "name,lat\nfoo,1\n").json()["errors"][0]["message"].startswith("Missing required columns")
    assert upload(client, "").status_code == 422
    assert upload(client, HEADER, dataset="parks").status_code == 422


def test_population_upload_validates_codes(client, database):
    report = upload(client, "commune_code,population,year\n99999,10,2025\n", dataset="population").json()
    assert report["rows_failed"] == 1 and report["errors"][0]["field"] == "commune_code"
