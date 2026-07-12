"""
Classical-CV principal palm line extraction (生命线/智慧线/感情线/命运线).

MediaPipe's 21 hand keypoints carry no crease information, so lines are
extracted from the palm ROI those keypoints define: CLAHE contrast
normalization → morphological black-hat (creases are darker than the
surrounding skin) → Otsu threshold inside the palm mask → connected
components → deterministic classification in a normalized palm coordinate
frame (u across the palm from the thumb side, v from wrist to finger bases).
This mirrors the approach of published palm-line detection work (see
docs/knowledge-base/palmistry.md §2 citations).

Honesty contract: a line the pipeline cannot confidently attribute is
reported as detected=False with zeroed measurements — never fabricated.
"""

import cv2
import numpy as np

from app.models.schemas import PalmLineKind, PalmLineMeasurement

# HAND_LANDMARK indices (mirror of packages/rule-engine hand-landmark-indices)
WRIST = 0
THUMB_CMC = 1
THUMB_MCP = 2
INDEX_MCP = 5
MIDDLE_MCP = 9
RING_MCP = 13
PINKY_MCP = 17

PALM_HULL_INDICES = [WRIST, THUMB_CMC, THUMB_MCP, INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP]

ALL_LINE_KINDS: list[PalmLineKind] = ["life", "head", "heart", "fate"]

# Minimum component length relative to palm length for a crease candidate.
MIN_COMPONENT_LENGTH_RATIO = 0.22

# Minimum clarity (scaled mean black-hat response) for a candidate. CLAHE
# amplifies sensor noise on low-texture skin and Otsu will happily binarize
# that noise into large components — a real crease has a much stronger mean
# response than binarized noise. Candidates below this floor are dropped
# (reported undetected) rather than guessed.
MIN_CLARITY_SCORE = 0.3


def _undetected(kind: PalmLineKind) -> PalmLineMeasurement:
    return PalmLineMeasurement(line=kind, detected=False, lengthRatio=0.0, clarityScore=0.0)


def _component_orientation_and_length(ys: np.ndarray, xs: np.ndarray) -> tuple[np.ndarray, float]:
    """PCA over component pixels: returns (unit principal axis [dx, dy], extent along it in px)."""
    pts = np.stack([xs.astype(np.float64), ys.astype(np.float64)], axis=1)
    mean = pts.mean(axis=0)
    centered = pts - mean
    cov = centered.T @ centered / max(len(pts) - 1, 1)
    eigvals, eigvecs = np.linalg.eigh(cov)
    axis = eigvecs[:, int(np.argmax(eigvals))]
    projections = centered @ axis
    return axis, float(projections.max() - projections.min())


def extract_palm_lines(
    gray: np.ndarray,
    normalized_landmarks: list[tuple[float, float]],
) -> list[PalmLineMeasurement]:
    height, width = gray.shape[:2]
    px = np.array(
        [(x * (width - 1), y * (height - 1)) for x, y in normalized_landmarks],
        dtype=np.float64,
    )

    wrist = px[WRIST]
    middle_mcp = px[MIDDLE_MCP]
    palm_length = float(np.linalg.norm(middle_mcp - wrist))
    palm_width = float(np.linalg.norm(px[PINKY_MCP] - px[INDEX_MCP]))
    if palm_length < 40 or palm_width < 30:
        # Palm too small in frame for crease extraction to be meaningful.
        return [_undetected(kind) for kind in ALL_LINE_KINDS]

    # Palm coordinate frame: v from wrist toward the middle-finger base,
    # u perpendicular, oriented so the thumb side is at low u.
    v_hat = (middle_mcp - wrist) / palm_length
    u_hat = np.array([-v_hat[1], v_hat[0]])
    if float((px[THUMB_CMC] - wrist) @ u_hat) > 0:
        u_hat = -u_hat

    # Region of interest: convex hull of the palm base keypoints.
    hull = cv2.convexHull(px[PALM_HULL_INDICES].astype(np.int32))
    mask = np.zeros((height, width), dtype=np.uint8)
    cv2.fillConvexPoly(mask, hull, 255)

    # Creases are darker than surrounding skin → black-hat responds to them.
    gray_u8 = gray.astype(np.uint8)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray_u8)
    kernel_size = max(9, int(palm_length / 12) | 1)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kernel_size, kernel_size))
    blackhat = cv2.morphologyEx(enhanced, cv2.MORPH_BLACKHAT, kernel)
    blackhat = cv2.bitwise_and(blackhat, blackhat, mask=mask)

    roi_values = blackhat[mask > 0]
    if roi_values.size == 0 or float(roi_values.max()) < 8:
        return [_undetected(kind) for kind in ALL_LINE_KINDS]

    _, binary = cv2.threshold(blackhat, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

    label_count, labels = cv2.connectedComponents(binary)

    candidates = []
    for label in range(1, label_count):
        ys, xs = np.nonzero(labels == label)
        if len(ys) < 30:
            continue
        axis, length_px = _component_orientation_and_length(ys, xs)
        if length_px < MIN_COMPONENT_LENGTH_RATIO * palm_length:
            continue

        centroid = np.array([xs.mean(), ys.mean()])
        u_c = 0.5 + float((centroid - wrist) @ u_hat) / palm_width
        v_c = float((centroid - wrist) @ v_hat) / palm_length
        # Angle between the component's principal axis and the palm's u axis:
        # 0° = runs across the palm ("horizontal"), 90° = wrist-to-fingers.
        cos_angle = abs(float(axis @ u_hat))
        angle_deg = float(np.degrees(np.arccos(np.clip(cos_angle, 0.0, 1.0))))

        clarity = min(1.0, float(blackhat[ys, xs].mean()) / 255.0 * 3.0)
        if clarity < MIN_CLARITY_SCORE:
            continue
        candidates.append(
            {
                "u": u_c,
                "v": v_c,
                "angle": angle_deg,
                "length_ratio": length_px / palm_length,
                "clarity": clarity,
            }
        )

    def matches(kind: PalmLineKind, c: dict) -> bool:
        if kind == "heart":  # 感情线: upper palm, runs across
            return 0.55 <= c["v"] <= 1.1 and c["angle"] < 40
        if kind == "head":  # 智慧线: mid palm, runs across
            return 0.28 <= c["v"] < 0.62 and c["angle"] < 40
        if kind == "life":  # 生命线: thumb side, steep/curving toward the wrist
            return c["u"] < 0.48 and 0.05 <= c["v"] <= 0.8 and c["angle"] >= 35
        # 命运线: central vertical toward the middle finger — not everyone has one
        return 0.32 <= c["u"] <= 0.68 and 0.1 <= c["v"] <= 0.85 and c["angle"] > 55

    # Greedy assignment, longest candidates first, one line kind per component.
    results: dict[PalmLineKind, PalmLineMeasurement] = {}
    for candidate in sorted(candidates, key=lambda c: -c["length_ratio"]):
        for kind in ALL_LINE_KINDS:
            if kind in results:
                continue
            if matches(kind, candidate):
                results[kind] = PalmLineMeasurement(
                    line=kind,
                    detected=True,
                    lengthRatio=min(2.0, round(candidate["length_ratio"], 4)),
                    clarityScore=round(candidate["clarity"], 4),
                )
                break

    return [results.get(kind, _undetected(kind)) for kind in ALL_LINE_KINDS]
