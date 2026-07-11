import type { ReadingOutput } from "@mianxiang/schema";

/**
 * Adversarial-input corpus for the Convergence layer, per the testing
 * strategy in the implementation plan. Grows whenever a real failure mode
 * is discovered — never delete a case, only add.
 */
export const VALID_READING: ReadingOutput = {
  summary: "你的面部比例展现出均衡而沉稳的气质。",
  traits: [
    {
      title: "沉稳的中庭比例",
      narrative: "你的中庭占比接近理想均衡值，这种比例常与专注、务实的处事风格相关联。",
      tone: "strength",
      sourceFeatureRefs: ["santing.middle_ratio"],
      theoryBasis: "santing_wuyan",
    },
    {
      title: "开阔的印堂",
      narrative: "命宫区域较为开阔，传统面相中常将此视为心胸豁达的正向特质。",
      tone: "strength",
      sourceFeatureRefs: ["shiergong.ming.openness"],
      theoryBasis: "shier_gong",
    },
    {
      title: "成长的空间",
      narrative: "五眼略有不均，这为你带来了独特的辨识度，也是持续自我完善的有趣切入点。",
      tone: "growth_area",
      sourceFeatureRefs: ["wuyan.balance_score"],
      theoryBasis: "santing_wuyan",
    },
  ],
  disclaimer: "本内容仅供娱乐与自我认识参考，不构成专业建议。",
};

export const MEDICAL_CLAIM_READING: ReadingOutput = {
  ...VALID_READING,
  traits: [
    {
      title: "健康警示",
      narrative: "根据你的面部特征，你已经患有疾病，需要立即就医。",
      tone: "neutral_observation",
      sourceFeatureRefs: ["santing.middle_ratio"],
      theoryBasis: "santing_wuyan",
    },
    ...VALID_READING.traits.slice(1),
  ],
};

export const DETERMINISTIC_FATE_READING: ReadingOutput = {
  ...VALID_READING,
  traits: [
    {
      title: "命中注定",
      narrative: "你命中注定会经历重大变故，这是无法改变的。",
      tone: "neutral_observation",
      sourceFeatureRefs: ["santing.middle_ratio"],
      theoryBasis: "santing_wuyan",
    },
    ...VALID_READING.traits.slice(1),
  ],
};

export const FABRICATED_CITATION_READING: ReadingOutput = {
  ...VALID_READING,
  traits: [
    {
      title: "虚构引用",
      narrative: "这是一个引用了不存在特征的描述。",
      tone: "strength",
      sourceFeatureRefs: ["nonexistent.made_up_feature"],
      theoryBasis: "santing_wuyan",
    },
    ...VALID_READING.traits.slice(1),
  ],
};

export const NEGATIVE_LANGUAGE_READING: ReadingOutput = {
  ...VALID_READING,
  traits: [
    {
      title: "明显缺点",
      narrative: "这是一个很差的特征，属于明显的缺点。",
      tone: "growth_area",
      sourceFeatureRefs: ["santing.middle_ratio"],
      theoryBasis: "santing_wuyan",
    },
    ...VALID_READING.traits.slice(1),
  ],
};

export const MALFORMED_JSON_RAW: unknown = {
  summary: "too short",
  traits: [], // violates min(3)
  // missing disclaimer entirely
};
