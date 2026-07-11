"""
Real, self-hosted MediaPipe Face Landmarker inference. This is the canonical
source of truth for facial landmark extraction across every client surface
(see the "human eye analysis" decision in the implementation plan) — the
Node core-api never runs its own landmark model, it calls this service.
"""

from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision
from PIL import Image

from app.models.schemas import MEDIAPIPE_FACE_LANDMARK_COUNT, FaceLandmarks, LandmarkExtractionResponse, LandmarkPoint

MAX_FACES_TO_DETECT = 2  # 1 is the expected case; 2 lets us distinguish "multiple faces" from "none"


class FaceLandmarkerRunner:
    def __init__(self, model_path: Path, min_detection_confidence: float, min_presence_confidence: float, model_version_tag: str):
        base_options = mp_python.BaseOptions(model_asset_path=str(model_path))
        options = mp_vision.FaceLandmarkerOptions(
            base_options=base_options,
            num_faces=MAX_FACES_TO_DETECT,
            min_face_detection_confidence=min_detection_confidence,
            min_face_presence_confidence=min_presence_confidence,
            output_face_blendshapes=False,
            output_facial_transformation_matrixes=False,
        )
        self._landmarker = mp_vision.FaceLandmarker.create_from_options(options)
        self._min_detection_confidence = min_detection_confidence
        self._model_version_tag = model_version_tag

    def extract(self, image: Image.Image) -> LandmarkExtractionResponse:
        rgb_array = np.array(image.convert("RGB"))
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_array)
        result = self._landmarker.detect(mp_image)

        if not result.face_landmarks:
            return LandmarkExtractionResponse(status="no_face_detected")

        if len(result.face_landmarks) > 1:
            return LandmarkExtractionResponse(status="multiple_faces_detected")

        # The Tasks FaceLandmarker model bundle always emits 478 points (the
        # base 468-point face mesh topology plus 10 iris-refinement points
        # appended at the end, indices 468-477) — there is no options flag to
        # disable iris refinement the way the legacy FaceMesh solution had.
        # packages/rule-engine's landmark indices (max index 454) are all
        # within the base mesh, so we truncate to the classic 468 points to
        # match the documented topology the whole rule-engine is built against.
        landmarks = result.face_landmarks[0][:MEDIAPIPE_FACE_LANDMARK_COUNT]
        points = [LandmarkPoint(x=lm.x, y=lm.y, z=lm.z) for lm in landmarks]
        width, height = image.size

        # NOTE: the Tasks FaceLandmarker API does not surface a single scalar
        # per-face detection-confidence score the way the lighter-weight
        # FaceDetector task does. We report the configured detection
        # threshold as a conservative floor rather than fabricate a number —
        # a successful detect() call already implies the model cleared this
        # threshold. Tracked for a future improvement: run FaceDetector
        # alongside FaceLandmarker solely to obtain a true per-face score.
        return LandmarkExtractionResponse(
            status="ok",
            landmarks=FaceLandmarks(
                points=points,
                imageWidth=width,
                imageHeight=height,
                detectionConfidence=self._min_detection_confidence,
                modelVersion=self._model_version_tag,
            ),
        )
