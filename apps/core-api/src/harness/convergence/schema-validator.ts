import { Injectable } from "@nestjs/common";
import type { ConvergenceCheckResult } from "@mianxiang/schema";
import { compatibilityOutputSchema, readingOutputSchema } from "@mianxiang/schema";

@Injectable()
export class SchemaValidator {
  validate(kind: "reading" | "compatibility", rawOutput: unknown): ConvergenceCheckResult {
    const schema = kind === "reading" ? readingOutputSchema : compatibilityOutputSchema;
    const result = schema.safeParse(rawOutput);

    if (result.success) {
      return { check: "schema", passed: true, violations: [] };
    }

    return {
      check: "schema",
      passed: false,
      violations: [],
      detail: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    };
  }
}
