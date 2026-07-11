import pytest
from pydantic import ValidationError

from app.models.schemas import MEDIAPIPE_FACE_LANDMARK_COUNT, FaceLandmarks, LandmarkExtractionResponse, LandmarkPoint


def _points(count: int) -> list[dict]:
    return [{"x": 0.5, "y": 0.5, "z": 0.0} for _ in range(count)]


def test_accepts_exactly_468_points():
    landmarks = FaceLandmarks(
        points=_points(MEDIAPIPE_FACE_LANDMARK_COUNT),
        imageWidth=1080,
        imageHeight=1080,
        detectionConfidence=0.9,
        modelVersion="face_landmarker_v2",
    )
    assert len(landmarks.points) == MEDIAPIPE_FACE_LANDMARK_COUNT


def test_rejects_wrong_point_count():
    with pytest.raises(ValidationError):
        FaceLandmarks(
            points=_points(10),
            imageWidth=1080,
            imageHeight=1080,
            detectionConfidence=0.9,
            modelVersion="face_landmarker_v2",
        )


def test_rejects_out_of_range_coordinates():
    with pytest.raises(ValidationError):
        LandmarkPoint(x=1.5, y=0.5, z=0.0)


def test_extraction_response_allows_null_landmarks_for_no_face_detected():
    response = LandmarkExtractionResponse(status="no_face_detected")
    assert response.landmarks is None


def test_extraction_response_serializes_with_camel_case_aliases():
    landmarks = FaceLandmarks(
        points=_points(MEDIAPIPE_FACE_LANDMARK_COUNT),
        imageWidth=1080,
        imageHeight=1080,
        detectionConfidence=0.9,
        modelVersion="face_landmarker_v2",
    )
    response = LandmarkExtractionResponse(status="ok", landmarks=landmarks)
    dumped = response.model_dump(by_alias=True)
    assert "imageWidth" in dumped["landmarks"]
    assert "detectionConfidence" in dumped["landmarks"]
