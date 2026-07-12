"""Contract shape tests for the palm pipeline pydantic models — mirrors
packages/schema/src/palm.ts (see the cross-language contract note in
app/models/schemas.py)."""

import pytest
from pydantic import ValidationError

from app.models.schemas import (
    MEDIAPIPE_HAND_LANDMARK_COUNT,
    HandLandmarks,
    LandmarkPoint,
    PalmLandmarkExtractionResponse,
    PalmLineMeasurement,
)


def make_points(count: int) -> list[LandmarkPoint]:
    return [LandmarkPoint(x=0.5, y=0.5, z=0.0) for _ in range(count)]


def test_hand_landmarks_requires_exactly_21_points():
    HandLandmarks(
        points=make_points(MEDIAPIPE_HAND_LANDMARK_COUNT),
        handedness="right",
        imageWidth=640,
        imageHeight=480,
        detectionConfidence=0.9,
        modelVersion="hand_landmarker_v1",
    )
    with pytest.raises(ValidationError):
        HandLandmarks(
            points=make_points(20),
            handedness="right",
            imageWidth=640,
            imageHeight=480,
            detectionConfidence=0.9,
            modelVersion="hand_landmarker_v1",
        )


def test_palm_response_serializes_with_camel_case_aliases():
    response = PalmLandmarkExtractionResponse(
        status="ok",
        landmarks=HandLandmarks(
            points=make_points(MEDIAPIPE_HAND_LANDMARK_COUNT),
            handedness="left",
            imageWidth=640,
            imageHeight=480,
            detectionConfidence=0.8,
            modelVersion="hand_landmarker_v1",
        ),
        lines=[PalmLineMeasurement(line="life", detected=True, lengthRatio=0.8, clarityScore=0.5)],
    )
    payload = response.model_dump(by_alias=True)
    assert payload["landmarks"]["imageWidth"] == 640
    assert payload["landmarks"]["handedness"] == "left"
    assert payload["lines"][0]["lengthRatio"] == 0.8
    assert payload["lines"][0]["clarityScore"] == 0.5


def test_palm_line_measurement_rejects_out_of_range_scores():
    with pytest.raises(ValidationError):
        PalmLineMeasurement(line="heart", detected=True, lengthRatio=0.5, clarityScore=1.5)
    with pytest.raises(ValidationError):
        PalmLineMeasurement(line="nonsense", detected=False, lengthRatio=0.0, clarityScore=0.0)
