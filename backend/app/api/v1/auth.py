from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.session import get_db
from app.schemas.auth import AuthSession, AuthUser, GoogleLoginRequest
from app.services.auth_service import AuthNotConfiguredError, InvalidCredentialError, decode_token, start_session

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)


@router.post("/google", response_model=AuthSession)
def login_with_google(
    body: GoogleLoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthSession:
    try:
        return start_session(db, body.credential, settings)
    except AuthNotConfiguredError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except InvalidCredentialError as error:
        raise HTTPException(status_code=401, detail=str(error)) from error


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    settings: Settings = Depends(get_settings),
) -> AuthUser:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    try:
        return decode_token(credentials.credentials, settings)
    except AuthNotConfiguredError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except InvalidCredentialError as error:
        raise HTTPException(status_code=401, detail=str(error)) from error


def require_admin(user: AuthUser = Depends(current_user), settings: Settings = Depends(get_settings)) -> AuthUser:
    if user.email.lower() not in settings.admin_email_list:
        raise HTTPException(status_code=403, detail="Administrator access is required")
    return user


@router.get("/me", response_model=AuthUser)
def read_current_user(user: AuthUser = Depends(current_user), settings: Settings = Depends(get_settings)) -> AuthUser:
    return AuthUser(email=user.email, name=user.name, picture=user.picture, is_admin=user.email.lower() in settings.admin_email_list)
