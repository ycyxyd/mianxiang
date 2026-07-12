import io

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from PIL import Image, UnidentifiedImageError

from app.models.schemas import PalmLandmarkExtractionResponse
from app.moderation.quality_gate import check_image_quality

router = APIRouter(prefix="/v1", tags=["palm"])


@router.post("/palm-landmarks", response_model=PalmLandmarkExtractionResponse, response_model_by_alias=True)
async def extract_palm_landmarks(request: Request, file: UploadFile = File(...)) -> PalmLandmarkExtractionResponse:
    raw_bytes = await file.read()
    try:
        image = Image.open(io.BytesIO(raw_bytes))
        image.load()
    except UnidentifiedImageError as exc:
        raise HTTPException(status_code=422, detail="Uploaded file is not a readable image.") from exc

    ok, reason = check_image_quality(image)
    if not ok:
        return PalmLandmarkExtractionResponse(status="low_quality", message=reason)

    runner = request.app.state.hand_landmarker_runner
    return runner.extract(image)
