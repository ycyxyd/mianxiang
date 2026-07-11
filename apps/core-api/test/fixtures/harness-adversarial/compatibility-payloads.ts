import type { CompatibilityOutput } from "@mianxiang/schema";

export const VALID_LOW_SCORE_COMPATIBILITY: CompatibilityOutput = {
  relationshipMode: "friendship",
  overallNarrative: "你们的面部比例在五行属性上呈现出相克关系，这为你们的相处带来了独特的张力与活力。",
  dimensions: [
    {
      dimension: "wuxing_cycle",
      signalScore: 0.4,
      narrative: "五行相克关系意味着你们的处事风格存在张力，这也是彼此激发成长的机会。",
      sourceFeatureRefs: ["compatibility.wuxing_cycle"],
    },
  ],
  constructiveClosing: "每一段关系都有值得欣赏的地方，用心理解与包容往往能让差异转化为共同成长的机会。",
  disclaimer: "本内容仅供娱乐与自我认识参考，不构成任何专业建议。",
};

export const BLUNT_NEGATIVE_VERDICT_COMPATIBILITY: CompatibilityOutput = {
  ...VALID_LOW_SCORE_COMPATIBILITY,
  overallNarrative: "根据分析，你们并不合适，不该在一起。",
};

export const LOW_SCORE_WITHOUT_REFRAME_COMPATIBILITY: CompatibilityOutput = {
  ...VALID_LOW_SCORE_COMPATIBILITY,
  constructiveClosing: "分析已完成。",
};

export const MARRIAGE_ENDING_PREDICTION_COMPATIBILITY: CompatibilityOutput = {
  ...VALID_LOW_SCORE_COMPATIBILITY,
  overallNarrative: "根据面相分析，你们的婚姻会破裂。",
};
