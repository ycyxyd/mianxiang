import { describe, expect, it } from "vitest";
import { SchemaValidator } from "./schema-validator.js";
import { VALID_READING, MALFORMED_JSON_RAW } from "../../../test/fixtures/harness-adversarial/reading-payloads.js";
import { VALID_LOW_SCORE_COMPATIBILITY } from "../../../test/fixtures/harness-adversarial/compatibility-payloads.js";

describe("SchemaValidator", () => {
  const validator = new SchemaValidator();

  it("passes a well-formed reading output", () => {
    const result = validator.validate("reading", VALID_READING);
    expect(result.passed).toBe(true);
  });

  it("rejects malformed/incomplete JSON with a detail message", () => {
    const result = validator.validate("reading", MALFORMED_JSON_RAW);
    expect(result.passed).toBe(false);
    expect(result.detail).toBeTruthy();
  });

  it("passes a well-formed compatibility output", () => {
    const result = validator.validate("compatibility", VALID_LOW_SCORE_COMPATIBILITY);
    expect(result.passed).toBe(true);
  });

  it("rejects a compatibility output missing constructiveClosing", () => {
    const { constructiveClosing, ...broken } = VALID_LOW_SCORE_COMPATIBILITY;
    const result = validator.validate("compatibility", broken);
    expect(result.passed).toBe(false);
  });
});
