import io

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from PIL import Image, UnidentifiedImageError

from app.models.schemas import LandmarkExtractionResponse
from app.moderation.quality_gate import check_image_quality

router = APIRouter(prefix="/v1", tags=["landmarks"])


@router.post("/landmarks", response_model=LandmarkExtractionResponse, response_model_by_alias=True)
async def extract_landmarks(request: Request, file: UploadFile = File(...)) -> LandmarkExtractionResponse:
    raw_bytes = await file.read()
    try:
        image = Image.open(io.BytesIO(raw_bytes))
        image.load()
    except UnidentifiedImageError as exc:
        raise HTTPException(status_code=422, detail="Uploaded file is not a readable image.") from exc

    ok, reason = check_image_quality(image)
    if not ok:
        return LandmarkExtractionResponse(status="low_quality", message=reason)

    runner = request.app.state.face_landmarker_runner
    return runner.extract(image)
