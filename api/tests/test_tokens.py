import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.auth import InvalidToken, TokenVerifier

ISSUER = "https://project.example/auth/v1"
KEY = ec.generate_private_key(ec.SECP256R1())


class Keys:
    def get_signing_key_from_jwt(self, token):
        return SimpleNamespace(key=KEY.public_key())


def token(key=KEY, algorithm="ES256", **changes):
    claims = {
        "sub": "7b0d1c2e-0000-4000-8000-000000000001",
        "aud": "authenticated",
        "iss": ISSUER,
        "exp": int(time.time()) + 600,
        "role": "authenticated",
        "session_id": "7b0d1c2e-0000-4000-8000-000000000002",
        **changes,
    }
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm=algorithm)


def verify(value):
    return TokenVerifier(Keys(), ISSUER).verify(value)


def test_valid_token_is_accepted():
    assert verify(token())["role"] == "authenticated"


@pytest.mark.parametrize(
    "changes",
    [
        {"exp": int(time.time()) - 600},
        {"exp": None},
        {"sub": None},
        {"aud": "anon"},
        {"iss": "https://other.example/auth/v1"},
        {"role": "anon"},
        {"role": "service_role"},
        {"is_anonymous": True},
        {"session_id": None},
    ],
)
def test_bad_claims_are_rejected(changes):
    with pytest.raises(InvalidToken):
        verify(token(**changes))


def test_token_from_another_key_is_rejected():
    with pytest.raises(InvalidToken):
        verify(token(key=ec.generate_private_key(ec.SECP256R1())))


def test_shared_secret_tokens_are_rejected():
    with pytest.raises(InvalidToken):
        verify(token(key="a-shared-secret-that-is-long-enough-for-hs256", algorithm="HS256"))


def test_garbage_is_rejected():
    with pytest.raises(InvalidToken):
        verify("not-a-token")
