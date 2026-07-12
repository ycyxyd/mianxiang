export type SupportedLocale = "zh-CN" | "en" | "de";
export type PlatformSurface = "weixin-mp" | "web" | "app-android" | "app-ios" | "app-harmony";

/**
 * Core copy keys shared by every surface. Two content *variants* exist per
 * locale: "repositioned" (used only by weixin-mp, per the WeChat Mini
 * Program compliance strategy — avoids 算命/面相/占卜/姻缘 and equivalent
 * terms in en/de) and "direct" (used by web/app/harmony, which are not
 * subject to WeChat's content review and can use direct Chinese-physiognomy
 * cultural framing).
 */
export interface CopyKeys {
  appName: string;
  onboardingTitle: string;
  onboardingSubtitle: string;
  consentTitle: string;
  consentBody: string;
  consentAccept: string;
  captureTitle: string;
  captureCta: string;
  analyzingLabel: string;
  readingResultTitle: string;
  compatibilityEntryTitle: string;
  compatibilityEntryCta: string;
  compatibilityResultTitle: string;
  compatibilityLowScoreReassurance: string;
  /** Relationship-mode picker (multi-person matching requires a declared
   *  relation). Flat keys so lintWeixinMpCopy's string scan covers them. */
  relationshipModePrompt: string;
  relationshipModeNewAcquaintance: string;
  relationshipModeFriend: string;
  relationshipModeColleague: string;
  relationshipModeClassmate: string;
  relationshipModeRomantic: string;
  relationshipModeSpouse: string;
  relationshipModeSibling: string;
  disclaimerFooter: string;
  configurationErrorTitle: string;
  configurationErrorBody: string;
  /** Palm (掌纹/手相) add-on — repositioned variant must stay clear of
   *  看相/手相-adjacent framing on the weixin-mp surface. */
  palmAddonTitle: string;
  palmAddonHint: string;
  palmCaptureTitle: string;
  /** Phone-OTP registration (app/web surfaces only; weixin-mp never links here). */
  registerTitle: string;
  registerSubtitle: string;
  registerPhonePlaceholder: string;
  registerCodePlaceholder: string;
  registerRequestCode: string;
  registerCta: string;
  registrationRequiredHint: string;
  /** Credits purchase page. */
  purchaseTitle: string;
  purchaseCta: string;
  creditsBalanceLabel: string;
  insufficientCreditsHint: string;
  /** WeChat blocks virtual-goods purchases in iOS mini-program clients. */
  iosPurchaseBlockedHint: string;
  /** Vision extraction failure messages, keyed by the 422 codes from
   *  POST /captures (see api-reference.md). */
  extractionNoFace: string;
  extractionMultipleFaces: string;
  extractionNoHand: string;
  extractionMultipleHands: string;
  extractionLowQuality: string;
}

export type ContentVariant = "repositioned" | "direct";
