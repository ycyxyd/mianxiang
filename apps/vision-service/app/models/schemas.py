"""
Pydantic mirror of packages/schema/src/landmarks.ts. Kept in sync via the
cross-language contract test — see
packages/schema/src/landmarks.contract.test.ts and
apps/vision-service/tests/test_contract.py.
"""

from typing import Literal

from pydantic import BaseModel, Field

MEDIAPIPE_FACE_LANDMARK_COUNT = 468


class LandmarkPoint(BaseModel):
    x: float = Field(ge=0.0, le=1.0)
    y: float = Field(ge=0.0, le=1.0)
    z: float


class FaceLandmarks(BaseModel):
    points: list[LandmarkPoint] = Field(min_length=MEDIAPIPE_FACE_LANDMARK_COUNT, max_length=MEDIAPIPE_FACE_LANDMARK_COUNT)
    image_width: int = Field(gt=0, alias="imageWidth")
    image_height: int = Field(gt=0, alias="imageHeight")
    detection_confidence: float = Field(ge=0.0, le=1.0, alias="detectionConfidence")
    model_version: str = Field(alias="modelVersion")

    model_config = {"populate_by_name": True}


LandmarkExtractionStatus = Literal["ok", "no_face_detected", "multiple_faces_detected", "low_quality"]


class LandmarkExtractionResponse(BaseModel):
    status: LandmarkExtractionStatus
    landmarks: FaceLandmarks | None = None
    message: str | None = None

    model_config = {"populate_by_name": True}
