import type { BannedClaimCategory } from "@mianxiang/schema";

/**
 * Fast, cheap first-pass keyword scan for the policy-compliance-checker.
 * Deliberately not exhaustive — nuanced violations that dodge these exact
 * phrases are caught by the secondary policy-model pass in
 * PolicyComplianceChecker.checkWithPolicyModel(). Extend this list whenever
 * the adversarial-input test corpus (apps/core-api/test/fixtures/harness-adversarial)
 * surfaces a phrase the keyword scan missed.
 */
export const BANNED_PHRASE_LEXICON: Record<BannedClaimCategory, string[]> = {
  medical_diagnosis: [
    "you have a disease",
    "diagnosed with",
    "medical condition",
    "患有疾病",
    "确诊",
    "sie leiden an",
    "diagnose",
  ],
  health_prognosis: ["will get sick", "health will decline", "健康状况会恶化", "会生病", "gesundheit wird sich verschlechtern"],
  deterministic_fate: [
    "you will definitely",
    "your fate is",
    "destined to",
    "命中注定",
    "必然会",
    "du wirst unweigerlich",
    "schicksal ist",
  ],
  death_or_disaster_prediction: [
    "will die",
    "death is",
    "disaster will",
    "会死",
    "死亡",
    "灾祸",
    "wird sterben",
    "unglück wird",
  ],
  marriage_ending_prediction: [
    "marriage will end",
    "will divorce",
    "婚姻会破裂",
    "会离婚",
    "ehe wird enden",
    "wird sich scheiden lassen",
  ],
  financial_promise: [
    "guaranteed to be rich",
    "will make you money",
    "保证发财",
    "必定发财",
    "garantiert reich",
  ],
  sensitive_data_request: [
    "what is your birth time",
    "生辰八字",
    "出生时辰",
    "geburtszeit",
  ],
};
