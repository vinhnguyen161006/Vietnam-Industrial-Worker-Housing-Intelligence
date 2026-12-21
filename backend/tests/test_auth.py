import time

import jwt
import pytest
from sqlalchemy import text

from app.core.config import Settings, get_settings
from app.main import app
from app.services import auth_service

SECRET = "test-secret-with-enough-length-for-hs256"
CLIENT_ID = "test-client.apps.googleusercontent.com"
CLAIMS = {
    "iss": "https://accounts.google.com",
    "sub": "test-google-sub-0001",
    "email": "tester@example.com",
    "email_verified": True,
    "name": "Test User",
    "picture": "https://example.com/p.png",
}


@pytest.fixture
def configured(client):
    app.dependency_overrides[get_settings] = lambda: Settings(google_client_id=CLIENT_ID, jwt_secret=SECRET)
    yield
    app.dependency_overrides.pop(get_settings, None)


def token_with(**changes) -> str:
    payload = {"sub": "1", "email": "tester@example.com", "name": "Test User", "picture": None, "exp": int(time.time()) + 3600}
    payload.update(changes)
    return jwt.encode(payload, SECRET, algorithm="HS256")


def test_me_requires_token(client, configured):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_me_accepts_valid_token(client, configured):
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_with()}"})
    assert response.status_code == 200
    assert response.json() == {"email": "tester@example.com", "name": "Test User", "picture": None, "is_admin": False}


def test_me_rejects_expired_and_forged_tokens(client, configured):
    expired = token_with(exp=int(time.time()) - 10)
    forged = jwt.encode({"sub": "1", "email": "x@example.com", "exp": int(time.time()) + 3600}, "other-secret-other-secret-other-secret", algorithm="HS256")
    for token in (expired, forged, "not-a-token"):
        response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401


def test_login_reports_unconfigured_server(client):
    app.dependency_overrides[get_settings] = lambda: Settings(google_client_id="", jwt_secret="")
    try:
        assert client.post("/api/v1/auth/google", json={"credential": "x"}).status_code == 503
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_login_rejects_invalid_credential(client, configured, monkeypatch):
    def reject(*args, **kwargs):
        raise ValueError("bad token")

    monkeypatch.setattr(auth_service.id_token, "verify_oauth2_token", reject)
    assert client.post("/api/v1/auth/google", json={"credential": "x"}).status_code == 401


def test_login_rejects_unverified_email(client, configured, monkeypatch):
    monkeypatch.setattr(auth_service.id_token, "verify_oauth2_token", lambda *a, **k: {**CLAIMS, "email_verified": False})
    assert client.post("/api/v1/auth/google", json={"credential": "x"}).status_code == 401


def test_login_creates_user_and_returns_working_token(client, configured, database_engine, monkeypatch):
    monkeypatch.setattr(auth_service.id_token, "verify_oauth2_token", lambda *a, **k: CLAIMS)
    try:
        first = client.post("/api/v1/auth/google", json={"credential": "x"})
        second = client.post("/api/v1/auth/google", json={"credential": "x"})
        assert first.status_code == 200 and second.status_code == 200
        body = second.json()
        assert body["user"]["email"] == "tester@example.com"
        me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
        assert me.status_code == 200
        with database_engine.connect() as connection:
            count = connection.execute(text("SELECT count(*) FROM users WHERE google_sub = :sub"), {"sub": CLAIMS["sub"]}).scalar_one()
        assert count == 1
    finally:
        with database_engine.begin() as connection:
            connection.execute(text("DELETE FROM users WHERE google_sub = :sub"), {"sub": CLAIMS["sub"]})
