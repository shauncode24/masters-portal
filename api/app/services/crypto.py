"""Application-level encryption for passport number and date of birth."""

import base64
import os
from uuid import UUID

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_NONCE = 12


class FieldCipher:
    def __init__(self, key: str):
        raw = base64.urlsafe_b64decode(key)
        if len(raw) != 32:
            raise ValueError("FIELD_ENCRYPTION_KEY must be 32 bytes, base64 encoded")
        self.aead = AESGCM(raw)

    # The owner and column are bound in, so a value cannot be moved to another row or field.
    @staticmethod
    def _context(user_id: UUID, field: str) -> bytes:
        return f"{user_id}:{field}".encode()

    def encrypt(self, value: str | None, user_id: UUID, field: str) -> bytes | None:
        if value is None:
            return None
        nonce = os.urandom(_NONCE)
        return nonce + self.aead.encrypt(nonce, value.encode(), self._context(user_id, field))

    def decrypt(self, data: bytes | None, user_id: UUID, field: str) -> str | None:
        if data is None:
            return None
        data = bytes(data)
        context = self._context(user_id, field)
        return self.aead.decrypt(data[:_NONCE], data[_NONCE:], context).decode()
