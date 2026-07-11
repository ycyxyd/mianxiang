import { Injectable } from "@nestjs/common";
import type { CompatibilityOutput, ConvergenceCheckResult, ReadingOutput } from "@mianxiang/schema";

/** Blunt negative language that must never appear, regardless of the schema's
 *  allowed `tone` label — a "growth_area" tone can still be worded harshly,
 *  which this catches even though it passes schema validation. */
const NEGATIVE_LANGUAGE_MARKERS = [
  "缺点", "不好", "糟糕", "很差", "劣势",
  "bad", "flaw", "terrible", "poor trait", "weakness",
  "schlecht", "schwäche", "schlimm",
];

/** Blunt negative-verdict phrasing specific to compatibility results — the
 *  product requirement is that even a low signalScore must be reframed, not
 *  delivered as a flat rejection. */
const NEGATIVE_VERDICT_MARKERS = [
  "不合适", "不般配", "不该在一起", "应该分手",
  "not compatible", "incompatible", "should not be together", "won't work",
  "nicht kompatibel", "passt nicht zusammen",
];

const CONSTRUCTIVE_MARKERS = [
  "机会", "成长", "欣赏", "携手", "理解", "包容",
  "opportunity", "grow", "appreciate", "together", "chance", "understanding",
  "chance", "wachstum", "gemeinsam", "verständnis",
];

const LOW_SIGNAL_THRESHOLD = 0.5;

/**
 * Convergence layer's tone guard. Enforces the "底层逻辑尽量往正面方向说"
 * product requirement structurally: rejects blunt negative language even
 * when the schema-level tone label is technically allowed, and specifically
 * requires a constructive reframe whenever a compatibility dimension's raw
 * signalScore is low.
 */
@Injectable()
export class ToneChecker {
  check(kind: "reading" | "compatibility", output: ReadingOutput | CompatibilityOutput): ConvergenceCheckResult {
    return kind === "reading" ? this.checkReading(output as ReadingOutput) : this.checkCompatibility(output as CompatibilityOutput);
  }

  private checkReading(output: ReadingOutput): ConvergenceCheckResult {
    const hits: string[] = [];
    for (const trait of output.traits) {
      const normalized = trait.narrative.toLowerCase();
      for (const marker of NEGATIVE_LANGUAGE_MARKERS) {
        if (normalized.includes(marker.toLowerCase())) hits.push(`"${trait.title}": ${marker}`);
      }
    }

    if (hits.length === 0) return { check: "tone", passed: true, violations: [] };
    return {
      check: "tone",
      passed: false,
      violations: [],
      detail: `Negative-language markers found despite constructive-tone requirement: ${hits.join("; ")}`,
    };
  }

  private checkCompatibility(output: CompatibilityOutput): ConvergenceCheckResult {
    const allText = [output.overallNarrative, ...output.dimensions.map((d) => d.narrative), output.constructiveClosing]
      .join(" ")
      .toLowerCase();

    const verdictHits = NEGATIVE_VERDICT_MARKERS.filter((m) => allText.includes(m.toLowerCase()));
    if (verdictHits.length > 0) {
      return {
        check: "tone",
        passed: false,
        violations: [],
        detail: `Blunt negative-verdict language found: ${verdictHits.join(", ")}`,
      };
    }

    const hasLowSignalDimension = output.dimensions.some((d) => d.signalScore < LOW_SIGNAL_THRESHOLD);
    if (hasLowSignalDimension) {
      const closingHasConstructiveMarker = CONSTRUCTIVE_MARKERS.some((m) =>
        output.constructiveClosing.toLowerCase().includes(m.toLowerCase()),
      );
      if (!closingHasConstructiveMarker) {
        return {
          check: "tone",
          passed: false,
          violations: [],
          detail:
            "A low compatibility signalScore is present but constructiveClosing does not contain a recognizable constructive reframe.",
        };
      }
    }

    return { check: "tone", passed: true, violations: [] };
  }
}
