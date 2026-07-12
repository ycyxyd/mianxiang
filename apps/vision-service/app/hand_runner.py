"""
Real, self-hosted MediaPipe Hand Landmarker inference (21 keypoints) — the
palm-side counterpart to mediapipe_runner.py, and likewise the canonical
source of truth for hand geometry across every client surface. Principal
palm LINES are not part of the landmark model; they are extracted separately
by app/palm/line_extractor.py from the palm ROI these landmarks define.
"""

from pathlib import Path

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision
from PIL import Image

from app.models.schemas import (
    MEDIAPIPE_HAND_LANDMARK_COUNT,
    HandLandmarks,
    LandmarkPoint,
    PalmLandmarkExtractionResponse,
)
from app.palm.line_extractor import extract_palm_lines

MAX_HANDS_TO_DETECT = 2  # 1 is the expected case; 2 distinguishes "multiple hands" from "none"


def _clamp01(value: float) -> float:
    return min(1.0, max(0.0, value))


class HandLandmarkerRunner:
    def __init__(
        self,
        model_path: Path,
        min_detection_confidence: float,
        min_presence_confidence: float,
        model_version_tag: str,
    ):
        base_options = mp_python.BaseOptions(model_asset_path=str(model_path))
        options = mp_vision.HandLandmarkerOptions(
            base_options=base_options,
            num_hands=MAX_HANDS_TO_DETECT,
            min_hand_detection_confidence=min_detection_confidence,
            min_hand_presence_confidence=min_presence_confidence,
        )
        self._landmarker = mp_vision.HandLandmarker.create_from_options(options)
        self._model_version_tag = model_version_tag

    def extract(self, image: Image.Image) -> PalmLandmarkExtractionResponse:
        rgb_array = np.array(image.convert("RGB"))
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_array)
        result = self._landmarker.detect(mp_image)

        if not result.hand_landmarks:
            return PalmLandmarkExtractionResponse(status="no_hand_detected")

        if len(result.hand_landmarks) > 1:
            return PalmLandmarkExtractionResponse(status="multiple_hands_detected")

        raw_points = result.hand_landmarks[0]
        if len(raw_points) != MEDIAPIPE_HAND_LANDMARK_COUNT:
            return PalmLandmarkExtractionResponse(
                status="no_hand_detected",
                message=f"Unexpected landmark count {len(raw_points)} from hand model",
            )

        # Landmarks can extend slightly outside the frame for a hand near the
        # edge; clamp to the wire contract's [0,1] range.
        points = [LandmarkPoint(x=_clamp01(lm.x), y=_clamp01(lm.y), z=lm.z) for lm in raw_points]

        # Tasks HandLandmarker reports handedness categories with a real score.
        handedness_category = result.handedness[0][0]
        handedness = "left" if handedness_category.category_name.lower() == "left" else "right"
        confidence = _clamp01(float(handedness_category.score))

        width, height = image.size
        gray = np.array(image.convert("L"))
        lines = extract_palm_lines(gray, [(p.x, p.y) for p in points])

        return PalmLandmarkExtractionResponse(
            status="ok",
            landmarks=HandLandmarks(
                points=points,
                handedness=handedness,
                imageWidth=width,
                imageHeight=height,
                detectionConfidence=confidence,
                modelVersion=self._model_version_tag,
            ),
            lines=lines,
        )
