"""
Deterministic image-quality gate applied before landmark extraction is even
attempted. Cheap checks that reject obviously unusable photos early, so the
more expensive MediaPipe inference (and, further downstream, the Harness
pipeline's Anthropic calls) never runs against unusable input.
"""

import numpy as np
from PIL import Image

MIN_DIMENSION_PX = 256
BLUR_VARIANCE_THRESHOLD = 80.0


def _laplacian_variance(gray: np.ndarray) -> float:
    """Simple discrete Laplacian convolution — high variance in the response
    indicates sharp edges (in focus); low variance indicates blur."""
    kernel = np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]], dtype=np.float32)
    padded = np.pad(gray, 1, mode="edge")
    response = np.zeros_like(gray, dtype=np.float32)
    for dy in range(3):
        for dx in range(3):
            weight = kernel[dy, dx]
            if weight == 0:
                continue
            response += weight * padded[dy : dy + gray.shape[0], dx : dx + gray.shape[1]]
    return float(response.var())


def check_image_quality(image: Image.Image) -> tuple[bool, str | None]:
    width, height = image.size
    if width < MIN_DIMENSION_PX or height < MIN_DIMENSION_PX:
        return False, f"Image too small ({width}x{height}); minimum is {MIN_DIMENSION_PX}px on each side."

    gray = np.array(image.convert("L"), dtype=np.float32)
    variance = _laplacian_variance(gray)
    if variance < BLUR_VARIANCE_THRESHOLD:
        return False, f"Image appears too blurry for reliable landmark extraction (sharpness score {variance:.1f})."

    return True, None
