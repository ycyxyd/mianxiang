"""
Environment-driven configuration. Mirrors the fail-fast philosophy of
packages/config on the Node side: a missing required setting raises at
import time (server refuses to start), never falls back to a bundled/mock
model asset.
"""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class VisionServiceConfig(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="VISION_SERVICE_", extra="ignore")

    face_landmarker_model_path: str = "models/face_landmarker.task"
    min_detection_confidence: float = 0.5
    min_presence_confidence: float = 0.5
    port: int = 8001
    model_version_tag: str = "face_landmarker_v2"

    def resolved_model_path(self) -> Path:
        return Path(self.face_landmarker_model_path).resolve()


def load_config() -> VisionServiceConfig:
    config = VisionServiceConfig()
    model_path = config.resolved_model_path()
    if not model_path.exists():
        raise RuntimeError(
            "MediaPipe Face Landmarker model asset not found at "
            f"'{model_path}'. Download it before starting this service:\n"
            "  curl -L -o models/face_landmarker.task "
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
            "face_landmarker/float16/1/face_landmarker.task\n"
            "See docs/deployment-runbook.md for provisioning details. "
            "This service refuses to start with a missing model rather than "
            "silently falling back to a mock landmark generator."
        )
    return config
