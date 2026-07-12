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
    hand_landmarker_model_path: str = "models/hand_landmarker.task"
    min_detection_confidence: float = 0.5
    min_presence_confidence: float = 0.5
    min_hand_detection_confidence: float = 0.5
    min_hand_presence_confidence: float = 0.5
    port: int = 8001
    model_version_tag: str = "face_landmarker_v2"
    hand_model_version_tag: str = "hand_landmarker_v1"

    def resolved_model_path(self) -> Path:
        return Path(self.face_landmarker_model_path).resolve()

    def resolved_hand_model_path(self) -> Path:
        return Path(self.hand_landmarker_model_path).resolve()


def _require_model(path: Path, label: str, download_name: str, download_url: str) -> None:
    if not path.exists():
        raise RuntimeError(
            f"MediaPipe {label} model asset not found at '{path}'. "
            "Download it before starting this service:\n"
            f"  curl -L -o {download_name} {download_url}\n"
            "See docs/deployment-runbook.md for provisioning details. "
            "This service refuses to start with a missing model rather than "
            "silently falling back to a mock landmark generator."
        )


def load_config() -> VisionServiceConfig:
    config = VisionServiceConfig()
    _require_model(
        config.resolved_model_path(),
        "Face Landmarker",
        "models/face_landmarker.task",
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    )
    _require_model(
        config.resolved_hand_model_path(),
        "Hand Landmarker",
        "models/hand_landmarker.task",
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    )
    return config
