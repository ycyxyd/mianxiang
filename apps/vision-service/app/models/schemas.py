"""
Pydantic mirror of packages/schema/src/landmarks.ts and
packages/schema/src/palm.ts. Kept in sync via the cross-language contract
tests in packages/schema.
"""

from typing import Literal

from pydantic import BaseModel, Field

MEDIAPIPE_FACE_LANDMARK_COUNT = 468
MEDIAPIPE_HAND_LANDMARK_COUNT = 21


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


# --- Palm pipeline (mirror of packages/schema/src/palm.ts) ---

Handedness = Literal["left", "right"]


class HandLandmarks(BaseModel):
    points: list[LandmarkPoint] = Field(min_length=MEDIAPIPE_HAND_LANDMARK_COUNT, max_length=MEDIAPIPE_HAND_LANDMARK_COUNT)
    handedness: Handedness
    image_width: int = Field(gt=0, alias="imageWidth")
    image_height: int = Field(gt=0, alias="imageHeight")
    detection_confidence: float = Field(ge=0.0, le=1.0, alias="detectionConfidence")
    model_version: str = Field(alias="modelVersion")

    model_config = {"populate_by_name": True}


PalmLineKind = Literal["life", "head", "heart", "fate"]


class PalmLineMeasurement(BaseModel):
    line: PalmLineKind
    detected: bool
    length_ratio: float = Field(ge=0.0, le=2.0, alias="lengthRatio")
    clarity_score: float = Field(ge=0.0, le=1.0, alias="clarityScore")

    model_config = {"populate_by_name": True}


PalmExtractionStatus = Literal["ok", "no_hand_detected", "multiple_hands_detected", "low_quality"]


class PalmLandmarkExtractionResponse(BaseModel):
    status: PalmExtractionStatus
    landmarks: HandLandmarks | None = None
    lines: list[PalmLineMeasurement] | None = None
    message: str | None = None

    model_config = {"populate_by_name": True}
