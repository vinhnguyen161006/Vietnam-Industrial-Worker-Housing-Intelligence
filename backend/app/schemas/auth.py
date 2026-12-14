from pydantic import BaseModel, Field


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=1)


class AuthUser(BaseModel):
    email: str
    name: str | None
    picture: str | None


class AuthSession(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUser
