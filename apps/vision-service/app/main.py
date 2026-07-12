from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import load_config
from app.hand_runner import HandLandmarkerRunner
from app.mediapipe_runner import FaceLandmarkerRunner
from app.routers.landmarks import router as landmarks_router
from app.routers.palm import router as palm_router

# Loaded (and validated) at import time: the process refuses to start if the
# MediaPipe model asset is missing, rather than booting into a broken state.
config = load_config()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.face_landmarker_runner = FaceLandmarkerRunner(
        model_path=config.resolved_model_path(),
        min_detection_confidence=config.min_detection_confidence,
        min_presence_confidence=config.min_presence_confidence,
        model_version_tag=config.model_version_tag,
    )
    app.state.hand_landmarker_runner = HandLandmarkerRunner(
        model_path=config.resolved_hand_model_path(),
        min_detection_confidence=config.min_hand_detection_confidence,
        min_presence_confidence=config.min_hand_presence_confidence,
        model_version_tag=config.hand_model_version_tag,
    )
    yield


app = FastAPI(
    title="mianxiang vision-service",
    description="Self-hosted MediaPipe Face Landmarker microservice — canonical facial landmark extraction.",
    version="0.1.0",
    lifespan=lifespan,
)
app.include_router(landmarks_router)
app.include_router(palm_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "model_version": config.model_version_tag}
