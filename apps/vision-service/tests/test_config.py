import pytest

from app.config import VisionServiceConfig, load_config


def test_load_config_raises_when_model_asset_missing(monkeypatch, tmp_path):
    monkeypatch.setenv("VISION_SERVICE_FACE_LANDMARKER_MODEL_PATH", str(tmp_path / "does_not_exist.task"))
    with pytest.raises(RuntimeError) as exc_info:
        load_config()
    assert "Face Landmarker model asset not found" in str(exc_info.value)


def test_load_config_succeeds_when_model_asset_present(monkeypatch, tmp_path):
    model_file = tmp_path / "face_landmarker.task"
    model_file.write_bytes(b"not a real model, just presence-checked")
    monkeypatch.setenv("VISION_SERVICE_FACE_LANDMARKER_MODEL_PATH", str(model_file))
    config = load_config()
    assert isinstance(config, VisionServiceConfig)
    assert config.resolved_model_path() == model_file.resolve()
