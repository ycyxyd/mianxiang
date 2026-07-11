import numpy as np
from PIL import Image

from app.moderation.quality_gate import check_image_quality


def _solid_color_image(width: int, height: int, color: tuple[int, int, int] = (128, 128, 128)) -> Image.Image:
    return Image.new("RGB", (width, height), color)


def _sharp_noise_image(width: int, height: int) -> Image.Image:
    rng = np.random.default_rng(seed=42)
    array = rng.integers(0, 256, size=(height, width, 3), dtype=np.uint8)
    return Image.fromarray(array, mode="RGB")


def test_rejects_images_below_minimum_dimension():
    ok, reason = check_image_quality(_sharp_noise_image(100, 100))
    assert ok is False
    assert "too small" in reason


def test_rejects_blurry_flat_color_image():
    ok, reason = check_image_quality(_solid_color_image(512, 512))
    assert ok is False
    assert "blurry" in reason


def test_accepts_sufficiently_large_sharp_image():
    ok, reason = check_image_quality(_sharp_noise_image(512, 512))
    assert ok is True
    assert reason is None
