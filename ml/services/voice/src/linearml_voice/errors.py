from __future__ import annotations


class VoiceServiceError(Exception):
    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class InvalidRequestError(VoiceServiceError):
    def __init__(self, message: str) -> None:
        super().__init__(message, 422)


class ModelNotReadyError(VoiceServiceError):
    def __init__(self) -> None:
        super().__init__("model not ready", 503)


class BackendError(VoiceServiceError):
    pass
