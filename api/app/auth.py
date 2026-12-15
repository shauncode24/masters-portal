"""Verification of Supabase access tokens against the project's signing keys."""

from typing import Any, Protocol

import jwt

Claims = dict[str, Any]

# Asymmetric only. A shared-secret algorithm would let anyone holding it mint tokens.
ALGORITHMS = ["ES256", "RS256"]


class InvalidToken(Exception):
    pass


class KeySource(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> Any: ...


class TokenVerifier:
    def __init__(self, keys: KeySource, issuer: str):
        self._keys = keys
        self._issuer = issuer

    @classmethod
    def for_supabase(cls, issuer: str, server_url: str) -> "TokenVerifier":
        keys = jwt.PyJWKClient(
            f"{server_url}/auth/v1/.well-known/jwks.json", cache_keys=True, timeout=10
        )
        return cls(keys, issuer)

    def verify(self, token: str) -> Claims:
        try:
            key = self._keys.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                key.key,
                algorithms=ALGORITHMS,
                audience="authenticated",
                issuer=self._issuer,
                options={"require": ["exp", "sub", "aud", "iss"]},
                leeway=10,
            )
        except jwt.PyJWTError as error:
            raise InvalidToken(str(error)) from error

        if claims.get("role") != "authenticated" or claims.get("is_anonymous"):
            raise InvalidToken("not a signed-in user token")
        if not claims.get("session_id"):
            raise InvalidToken("token has no session")
        return claims
