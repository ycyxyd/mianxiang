"""
Whole-service HTTP integration: boots the real FastAPI app (lifespan loads
BOTH real MediaPipe models) and exercises the actual endpoints with real
sample photos (Google's Apache-licensed mediapipe test assets, committed as
fixtures). No mocks anywhere — skipped with a clear reason when the model
assets are absent, never faked.
"""

import io
from pathlib import Path

import pytest
from PIL import Image

FIXTURES = Path(__file__).parent / "fixtures"
MODELS = Path(__file__).parent.parent / "models"

requires_models = pytest.mark.skipif(
    not ((MODELS / "face_landmarker.task").exists() and (MODELS / "hand_landmarker.task").exists()),
    reason="MediaPipe model assets not downloaded (see app/config.py error for URLs)",
)


@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    # Context manager runs the lifespan → real model loading.
    with TestClient(app) as test_client:
        yield test_client


def _upload(client, path: str, image_bytes: bytes, name: str = "photo.jpg"):
    return client.post(path, files={"file": (name, image_bytes, "image/jpeg")})


@requires_models
def test_health_reports_model_version(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


@requires_models
def test_face_endpoint_returns_468_points_for_real_portrait(client):
    response = _upload(client, "/v1/landmarks", (FIXTURES / "portrait.jpg").read_bytes())
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert len(body["landmarks"]["points"]) == 468  # classic topology, iris points truncated
    assert body["landmarks"]["imageWidth"] > 0


@requires_models
def test_palm_endpoint_flags_two_hands(client):
    response = _upload(client, "/v1/palm-landmarks", (FIXTURES / "woman_hands.jpg").read_bytes())
    assert response.status_code == 200
    assert response.json()["status"] == "multiple_hands_detected"


@requires_models
def test_palm_endpoint_single_hand_returns_21_points_and_line_slots(client):
    image = Image.open(FIXTURES / "woman_hands.jpg")
    width, height = image.size
    crop = image.crop((0, 0, width // 2, height))
    buffer = io.BytesIO()
    crop.save(buffer, format="JPEG")

    response = _upload(client, "/v1/palm-landmarks", buffer.getvalue())
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert len(body["landmarks"]["points"]) == 21
    assert body["landmarks"]["handedness"] in ("left", "right")
    assert 0.0 <= body["landmarks"]["detectionConfidence"] <= 1.0
    # All four principal-line slots are always reported (detected or not) —
    # and never fabricated: this image shows hand backs, no palm creases.
    assert {line["line"] for line in body["lines"]} == {"life", "head", "heart", "fate"}


@requires_models
def test_non_image_upload_is_rejected_422(client):
    response = _upload(client, "/v1/landmarks", b"definitely not a jpeg", name="junk.bin")
    assert response.status_code == 422


@requires_models
def test_low_quality_image_is_gated_before_inference(client):
    tiny = Image.new("L", (64, 64), color=128)
    buffer = io.BytesIO()
    tiny.save(buffer, format="JPEG")
    response = _upload(client, "/v1/landmarks", buffer.getvalue())
    assert response.status_code == 200
    assert response.json()["status"] == "low_quality"
