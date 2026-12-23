import os
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv

from auth.security import hash_password, verify_password


load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60


def create_access_token(username: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": username,
        "role": role,
        "exp": expire
    }

    return jwt.encode(
        payload,
        JWT_SECRET,
        algorithm=JWT_ALGORITHM
    )


def decode_access_token(token: str):
    try:
        payload = jwt.decode(
            token,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM]
        )
        return payload
    except jwt.InvalidTokenError:
        return None


def get_current_user(token: str):
    payload = decode_access_token(token)

    if not payload:
        raise ValueError("Invalid or expired token")

    username = payload.get("sub")

    if not username:
        raise ValueError("Invalid token")

    return username