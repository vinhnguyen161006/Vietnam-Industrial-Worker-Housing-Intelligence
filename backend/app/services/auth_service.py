from datetime import datetime, timedelta, timezone

import jwt
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.user import User
from app.schemas.auth import AuthSession, AuthUser

ALGORITHM = "HS256"
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


class AuthNotConfiguredError(RuntimeError):
    pass


class InvalidCredentialError(ValueError):
    pass


def require_configured(settings: Settings) -> None:
    if not settings.google_client_id or not settings.jwt_secret:
        raise AuthNotConfiguredError("Google sign-in is not configured")


def verify_google_credential(credential: str, settings: Settings) -> dict:
    require_configured(settings)
    try:
        claims = id_token.verify_oauth2_token(credential, google_requests.Request(), settings.google_client_id)
    except ValueError as error:
        raise InvalidCredentialError("Invalid Google credential") from error
    if claims.get("iss") not in GOOGLE_ISSUERS or not claims.get("email_verified") or not claims.get("email"):
        raise InvalidCredentialError("Google account email is not verified")
    return claims


def upsert_user(db: Session, claims: dict) -> User:
    values = {
        "google_sub": claims["sub"],
        "email": claims["email"],
        "name": claims.get("name"),
        "picture": claims.get("picture"),
    }
    statement = (
        insert(User)
        .values(**values)
        .on_conflict_do_update(
            index_elements=[User.google_sub],
            set_={**{key: value for key, value in values.items() if key != "google_sub"}, "last_login_at": func.now()},
        )
        .returning(User)
    )
    user = db.execute(statement).scalar_one()
    db.commit()
    return user


def issue_token(user: User, settings: Settings) -> str:
    require_configured(settings)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "name": user.name,
        "picture": user.picture,
        "iat": now,
        "exp": now + timedelta(hours=settings.jwt_ttl_hours),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def decode_token(token: str, settings: Settings) -> AuthUser:
    require_configured(settings)
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError as error:
        raise InvalidCredentialError("Invalid or expired token") from error
    return AuthUser(email=payload["email"], name=payload.get("name"), picture=payload.get("picture"))


def start_session(db: Session, credential: str, settings: Settings) -> AuthSession:
    claims = verify_google_credential(credential, settings)
    user = upsert_user(db, claims)
    return AuthSession(
        access_token=issue_token(user, settings),
        user=AuthUser(email=user.email, name=user.name, picture=user.picture, is_admin=user.email.lower() in settings.admin_email_list),
    )
