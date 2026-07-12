"""
Synthetic-image tests for the classical-CV palm line extractor: draw dark
creases at known positions inside a synthetic palm geometry and assert the
extractor finds (and refuses to invent) the principal lines.
"""

import cv2
import numpy as np

from app.palm.line_extractor import extract_palm_lines

IMAGE_SIZE = 640
SKIN = 190
CREASE = 80


def synthetic_landmarks() -> list[tuple[float, float]]:
    """21 normalized keypoints for an upright right-hand palm facing the
    camera: wrist at the bottom, finger MCPs across the top of the palm,
    thumb on the left side of the image."""
    points = [(0.5, 0.5)] * 21
    points[0] = (0.50, 0.85)  # wrist
    points[1] = (0.32, 0.76)  # thumb cmc
    points[2] = (0.27, 0.66)  # thumb mcp
    points[3] = (0.24, 0.58)
    points[4] = (0.22, 0.52)
    points[5] = (0.36, 0.42)  # index mcp
    points[9] = (0.48, 0.40)  # middle mcp
    points[13] = (0.58, 0.41)  # ring mcp
    points[17] = (0.68, 0.44)  # pinky mcp
    for base, x in ((5, 0.35), (9, 0.48), (13, 0.59), (17, 0.70)):
        for offset in (1, 2, 3):
            points[base + offset] = (x, 0.40 - offset * 0.07)
    return points


def blank_palm() -> np.ndarray:
    image = np.full((IMAGE_SIZE, IMAGE_SIZE), SKIN, dtype=np.uint8)
    noise = np.random.default_rng(42).normal(0, 2.0, image.shape)
    return np.clip(image.astype(np.float64) + noise, 0, 255).astype(np.uint8)


def to_px(p: tuple[float, float]) -> tuple[int, int]:
    return int(p[0] * (IMAGE_SIZE - 1)), int(p[1] * (IMAGE_SIZE - 1))


def draw_crease(image: np.ndarray, points: list[tuple[float, float]]) -> None:
    px_points = np.array([to_px(p) for p in points], dtype=np.int32)
    cv2.polylines(image, [px_points], isClosed=False, color=CREASE, thickness=4, lineType=cv2.LINE_AA)


def test_detects_drawn_principal_lines():
    image = blank_palm()
    # 感情线: upper palm, across (v≈0.75)
    draw_crease(image, [(0.37, 0.52), (0.50, 0.505), (0.64, 0.51)])
    # 智慧线: mid palm, across (v≈0.45)
    draw_crease(image, [(0.38, 0.66), (0.50, 0.645), (0.62, 0.65)])
    # 生命线: thumb side, steep arc toward the wrist
    draw_crease(image, [(0.40, 0.55), (0.36, 0.65), (0.37, 0.78)])

    results = {m.line: m for m in extract_palm_lines(image, synthetic_landmarks())}

    assert results["heart"].detected, "drawn heart line should be detected"
    assert results["head"].detected, "drawn head line should be detected"
    assert results["life"].detected, "drawn life line should be detected"
    for kind in ("heart", "head", "life"):
        assert 0.2 <= results[kind].length_ratio <= 2.0
        assert results[kind].clarity_score > 0.05


def test_blank_palm_reports_all_lines_undetected():
    results = extract_palm_lines(blank_palm(), synthetic_landmarks())
    assert len(results) == 4
    for measurement in results:
        assert measurement.detected is False, f"{measurement.line} must not be fabricated on a blank palm"
        assert measurement.length_ratio == 0.0
        assert measurement.clarity_score == 0.0


def test_tiny_hand_region_is_rejected_not_guessed():
    # Collapse all landmarks into a ~10px region: extraction must bail out.
    tiny = [(0.5 + x * 0.01, 0.5 + y * 0.01) for x, y in synthetic_landmarks()]
    results = extract_palm_lines(blank_palm(), tiny)
    assert all(not m.detected for m in results)


def _rotate(point, angle_rad, center=(0.5, 0.5)):
    import math

    x, y = point[0] - center[0], point[1] - center[1]
    cos_a, sin_a = math.cos(angle_rad), math.sin(angle_rad)
    return (center[0] + x * cos_a - y * sin_a, center[1] + x * sin_a + y * cos_a)


def test_rotation_invariance_of_line_classification():
    """The classifier works in the palm coordinate frame (wrist→middle-MCP
    axis), so a hand photographed at an angle must classify the same lines —
    users do not hold their hand perfectly upright."""
    import math

    angle = math.radians(25)
    landmarks = [_rotate(p, angle) for p in synthetic_landmarks()]

    image = blank_palm()
    heart = [(0.37, 0.52), (0.50, 0.505), (0.64, 0.51)]
    head = [(0.38, 0.66), (0.50, 0.645), (0.62, 0.65)]
    life = [(0.40, 0.55), (0.36, 0.65), (0.37, 0.78)]
    for crease in (heart, head, life):
        draw_crease(image, [_rotate(p, angle) for p in crease])

    results = {m.line: m for m in extract_palm_lines(image, landmarks)}

    assert results["heart"].detected, "heart line must survive a 25° rotation"
    assert results["head"].detected, "head line must survive a 25° rotation"
    assert results["life"].detected, "life line must survive a 25° rotation"
