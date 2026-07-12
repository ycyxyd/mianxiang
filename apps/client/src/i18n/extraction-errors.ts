import type { CopyKeys } from "./index";
import { useCopy } from "./index";

/** Maps POST /captures 422 codes to localized copy; falls back to the
 *  server-provided message for codes this client version doesn't know. */
export function extractionErrorMessage(code: string | undefined, fallback: string): string {
  const copy: CopyKeys = useCopy();
  switch (code) {
    case "no_face_detected":
      return copy.extractionNoFace;
    case "multiple_faces_detected":
      return copy.extractionMultipleFaces;
    case "no_hand_detected":
      return copy.extractionNoHand;
    case "multiple_hands_detected":
      return copy.extractionMultipleHands;
    case "low_quality":
      return copy.extractionLowQuality;
    default:
      return fallback;
  }
}
