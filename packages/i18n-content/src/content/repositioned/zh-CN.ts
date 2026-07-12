import type { CopyKeys } from "../../types.js";

/** WeChat Mini Program surface copy — deliberately avoids 算命/看相/面相/占卜/姻缘/生辰八字/风水. */
export const content: CopyKeys = {
  appName: "识己 · AI人像洞察",
  onboardingTitle: "用AI读懂你的独特气质",
  onboardingSubtitle: "上传一张照片，获得专属的性格特质洞察与社交匹配建议",
  consentTitle: "开始前，请了解",
  consentBody:
    "我们会分析你上传照片中的面部比例特征，生成性格洞察内容。照片仅用于本次分析，你可以随时在「我的」中删除相关数据。",
  consentAccept: "我已了解，同意开始",
  captureTitle: "拍摄或上传一张正面照片",
  captureCta: "开始分析",
  analyzingLabel: "AI正在生成你的专属洞察…",
  readingResultTitle: "你的专属特质洞察",
  compatibilityEntryTitle: "看看你们有多合拍",
  compatibilityEntryCta: "开始匹配",
  compatibilityResultTitle: "你们的相处风格洞察",
  compatibilityLowScoreReassurance: "每一种组合都有值得欣赏的地方，这份报告更多是给你们的相处小建议。",
  relationshipModePrompt: "选择你们的关系",
  relationshipModeNewAcquaintance: "新认识",
  relationshipModeFriend: "朋友",
  relationshipModeColleague: "同事",
  relationshipModeClassmate: "同学",
  relationshipModeRomantic: "恋人",
  relationshipModeSpouse: "夫妻",
  relationshipModeSibling: "兄弟姐妹",
  disclaimerFooter: "本内容基于人像特征分析生成，仅供娱乐与自我认识参考，不构成任何专业建议。",
  configurationErrorTitle: "功能暂时无法使用",
  configurationErrorBody: "该功能所需的服务尚未配置完成，请稍后再试或联系客服。",
};
