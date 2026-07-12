/**
 * Dev/test data generator — populates the LOCAL database with realistic,
 * schema-validated data so the client UI, credit flows, and report pages can
 * be exercised without Anthropic/OSS credentials.
 *
 * - Every snapshot/output is validated against the real zod contracts before
 *   insert (invalid seed data would poison manual testing).
 * - Deterministic: a seeded LCG makes runs reproducible.
 * - Refuses to run against production (NODE_ENV guard) and is idempotent-ish:
 *   seeded rows are tagged via the seed users' locale+phoneHash prefix, and
 *   re-running first deletes previously seeded users.
 *
 * Run: pnpm --filter @mianxiang/core-api seed:dev
 */

import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import {
  compatibilityOutputSchema,
  featureSnapshotSchema,
  palmFeatureSnapshotSchema,
  readingOutputSchema,
  type CompatibilityOutput,
  type FeatureSnapshot,
  type PalmFeatureSnapshot,
  type ReadingOutput,
} from "@mianxiang/schema";
import { CURRENT_POLICY_VERSION } from "@mianxiang/schema";
import { randomUUID } from "node:crypto";

if (process.env.NODE_ENV === "production") {
  console.error("seed-dev-data refuses to run with NODE_ENV=production.");
  process.exit(1);
}

const SEED_TAG = "seed-dev";
const prisma = new PrismaClient();

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}
const rand = lcg(20260713);

const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
const between = (lo: number, hi: number) => lo + rand() * (hi - lo);

const SHAPES = ["jin", "mu", "shui", "huo", "tu"] as const;
const MODES = ["new_acquaintance", "friend", "colleague", "classmate", "romantic", "spouse", "sibling"] as const;

function faceSnapshot(): FeatureSnapshot {
  const upper = between(0.28, 0.38);
  const middle = between(0.28, 0.38);
  const lower = 1 - upper - middle;
  return featureSnapshotSchema.parse({
    snapshotId: randomUUID(),
    santingWuyan: [
      { featureRef: "santing.upper_ratio", label: "上停占比（少年运）", value: upper, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.middle_ratio", label: "中停占比（中年运）", value: middle, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.lower_ratio", label: "下停占比（晚年运）", value: lower, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "wuyan.inter_eye_ratio", label: "眼间距", value: between(0.16, 0.24), unit: "ratio", theoryBasis: "santing_wuyan" },
    ],
    shierGong: [
      { featureRef: "shiergong.ming.openness", label: "命宫开阔度", value: between(0.15, 0.3), unit: "ratio", theoryBasis: "shier_gong", palace: "ming" },
      { featureRef: "shiergong.caibo.prominence", label: "财帛宫", value: between(0.1, 0.3), unit: "ratio", theoryBasis: "shier_gong", palace: "caibo" },
    ],
    wuxing: {
      faceShape: pick(SHAPES),
      shapeConfidence: between(0.35, 0.9),
      measurements: [
        { featureRef: "wuxing.width_height_ratio", label: "面部宽高比", value: between(0.6, 0.9), unit: "ratio", theoryBasis: "wuxing" },
        { featureRef: "wuxing.jaw_angularity", label: "下颌棱角度", value: between(0.3, 0.8), unit: "score", theoryBasis: "wuxing" },
      ],
    },
    computedAt: new Date().toISOString(),
    visionServiceVersion: "face_landmarker_v2",
    ruleEngineVersion: "0.1.0",
  });
}

function palmSnapshot(): PalmFeatureSnapshot {
  return palmFeatureSnapshotSchema.parse({
    snapshotId: randomUUID(),
    palm: {
      handShape: pick(SHAPES),
      shapeConfidence: between(0.3, 0.85),
      handedness: rand() > 0.5 ? "left" : "right",
      measurements: [
        { featureRef: "palm.aspect_ratio", label: "掌长宽比", value: between(0.95, 1.5), unit: "ratio", theoryBasis: "wuxing_hand" },
        { featureRef: "palm.finger_palm_ratio", label: "指掌比(中指)", value: between(0.62, 0.92), unit: "ratio", theoryBasis: "wuxing_hand" },
        { featureRef: "palm.digit_ratio_2d4d", label: "食指/无名指比", value: between(0.88, 1.05), unit: "ratio", theoryBasis: "five_fingers" },
        { featureRef: "palm.life_line_detected", label: "生命线检出", value: 1, unit: "score", theoryBasis: "palm_lines" },
        { featureRef: "palm.life_line_length", label: "生命线长度比", value: between(0.5, 1.1), unit: "ratio", theoryBasis: "palm_lines" },
      ],
    },
    computedAt: new Date().toISOString(),
    visionServiceVersion: "hand_landmarker_v1",
    ruleEngineVersion: "0.1.0",
  });
}

function readingOutput(withPalm: boolean): ReadingOutput {
  const traits: ReadingOutput["traits"] = [
    {
      title: "沉稳的行动节奏",
      narrative: "中停比例显示出你在行动前习惯充分权衡，这种节奏让你在关键决策上更稳健。",
      tone: "strength",
      sourceFeatureRefs: ["santing.middle_ratio"],
      theoryBasis: "santing_wuyan",
    },
    {
      title: "开阔的思维空间",
      narrative: "命宫区域的开阔度对应传统上所说的心胸格局，提示你面对分歧时更容易保持包容。",
      tone: "neutral_observation",
      sourceFeatureRefs: ["shiergong.ming.openness"],
      theoryBasis: "shier_gong",
    },
    {
      title: "值得投入的表达练习",
      narrative: "面部轮廓的棱角度提示你的想法有力量，练习更柔和的表达方式会让它们更容易被接纳——这是一个成长空间而非缺点。",
      tone: "growth_area",
      sourceFeatureRefs: ["wuxing.jaw_angularity"],
      theoryBasis: "wuxing",
    },
  ];
  if (withPalm) {
    traits.push({
      title: "手面相互为印证的行动力",
      narrative: "掌型的指掌比例与面部中停呼应，二者共同指向踏实的执行风格。",
      tone: "strength",
      sourceFeatureRefs: ["palm.finger_palm_ratio", "santing.middle_ratio"],
      theoryBasis: "wuxing_hand",
    });
  }
  return readingOutputSchema.parse({
    summary: "整体呈现稳健而有韧性的特质组合，行动与思考的平衡是你的底色。",
    traits,
    disclaimer: "本内容基于人像特征分析生成，仅供娱乐与自我认识参考，不构成任何专业建议。",
  });
}

function compatibilityOutput(mode: (typeof MODES)[number], withHands: boolean): CompatibilityOutput {
  const dimensions: CompatibilityOutput["dimensions"] = [
    {
      dimension: "wuxing_cycle",
      signalScore: between(0.4, 0.9),
      narrative: "两人的五行属性形成互动，彼此都能从对方身上获得不同视角。",
      sourceFeatureRefs: ["compatibility.wuxing_cycle"],
    },
    {
      dimension: "santing_balance",
      signalScore: between(0.4, 0.95),
      narrative: "面部结构比例的相近程度反映出相似的生活节奏。",
      sourceFeatureRefs: ["compatibility.santing_balance"],
    },
    {
      dimension: "temperament_complement",
      signalScore: between(0.3, 0.95),
      narrative: "性情特质上存在互补空间，差异是分工的天然基础。",
      sourceFeatureRefs: ["compatibility.temperament_complement"],
    },
  ];
  if (withHands) {
    dimensions.push({
      dimension: "wuxing_hand_cycle",
      signalScore: pick([0.4, 0.7, 0.9]),
      narrative: "掌型五行的互动为两人的配合再添一个观察维度。",
      sourceFeatureRefs: ["compatibility.wuxing_hand_cycle"],
    });
  }
  return compatibilityOutputSchema.parse({
    relationshipMode: mode,
    overallNarrative: "这是一段有基础、也有成长空间的关系组合，双方的差异更多是互补而非阻碍。",
    dimensions,
    constructiveClosing: "用心倾听与包容，把差异当作了解彼此的入口，你们的默契会随着相处不断加深。",
    disclaimer: "本内容仅供娱乐与自我认识参考。",
  });
}

async function main(): Promise<void> {
  // Remove previously seeded data (cascade by hand — FK order matters).
  const seededUsers = await prisma.user.findMany({ where: { phoneHash: { startsWith: SEED_TAG } } });
  const seededIds = seededUsers.map((u) => u.id);
  if (seededIds.length > 0) {
    await prisma.reading.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.compatibilityReport.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.paymentTransaction.deleteMany({ where: { order: { userId: { in: seededIds } } } });
    await prisma.creditLedgerEntry.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.order.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.pushSubscription.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.landmarkFeatureSnapshot.deleteMany({ where: { capture: { userId: { in: seededIds } } } });
    await prisma.faceCapture.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.consentRecord.deleteMany({ where: { userId: { in: seededIds } } });
    await prisma.user.deleteMany({ where: { id: { in: seededIds } } });
    console.log(`cleaned ${seededIds.length} previously seeded users`);
  }

  const summary = { users: 0, captures: 0, readings: 0, reports: 0, orders: 0, ledger: 0 };

  for (let i = 0; i < 6; i++) {
    const registered = i % 2 === 0;
    const user = await prisma.user.create({
      data: {
        locale: pick(["zh_CN", "en", "de"] as const),
        phoneHash: `${SEED_TAG}-${createHash("sha256").update(`user-${i}`).digest("hex").slice(0, 24)}`,
        ...(registered ? {} : {}),
      },
    });
    summary.users++;

    const consent = await prisma.consentRecord.create({
      data: { userId: user.id, purpose: "photo_processing", policyVersion: "2026-07-11" },
    });

    await prisma.creditLedgerEntry.create({ data: { userId: user.id, delta: 1, reason: "signup_grant" } });
    summary.ledger++;

    // captures: 2 faces + 1 palm each
    const captureIds: { face: string[]; palm: string[]; faceSnap: string[]; palmSnap: string[] } = {
      face: [],
      palm: [],
      faceSnap: [],
      palmSnap: [],
    };
    for (const kind of ["face", "face", "palm"] as const) {
      const snapshot = kind === "face" ? faceSnapshot() : palmSnapshot();
      const capture = await prisma.faceCapture.create({
        data: {
          userId: user.id,
          consentRecordId: consent.id,
          kind,
          storageObjectKey: `captures/${user.id}/${randomUUID()}.jpg`,
          captureSource: pick(["upload", "camera"] as const),
          platformSurface: pick(["web", "weixin_mp", "app_android"] as const),
          moderationStatus: "approved",
          retentionExpiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
          featureSnapshot: {
            create: {
              derivedFeatures: snapshot as object,
              visionServiceVersion: snapshot.visionServiceVersion,
              ruleEngineVersion: "0.1.0",
            },
          },
        },
        include: { featureSnapshot: true },
      });
      captureIds[kind].push(capture.id);
      captureIds[kind === "face" ? "faceSnap" : "palmSnap"].push(capture.featureSnapshot!.id);
      summary.captures++;
    }

    // one succeeded reading (half combined face+palm), one fail_closed sample
    const withPalm = i % 2 === 0;
    const okOutput = readingOutput(withPalm);
    const okRun = await prisma.harnessRun.create({
      data: {
        kind: "reading",
        contextPayload: { seeded: true } as object,
        constraintConfigVersion: CURRENT_POLICY_VERSION.version,
        attempts: [{ attemptNumber: 1, modelId: SEED_TAG, rawOutput: okOutput, convergenceResults: [], converged: true }] as object,
        finalStatus: "succeeded",
      },
    });
    await prisma.reading.create({
      data: {
        userId: user.id,
        featureSnapshotId: captureIds.faceSnap[0]!,
        ...(withPalm ? { palmSnapshotId: captureIds.palmSnap[0]! } : {}),
        harnessRunId: okRun.id,
        output: okOutput as object,
        status: "succeeded",
        platformSurface: "web",
        locale: "zh_CN",
      },
    });
    await prisma.creditLedgerEntry.create({ data: { userId: user.id, delta: -1, reason: "reading_consumed" } });
    summary.readings++;
    summary.ledger++;

    const failedRun = await prisma.harnessRun.create({
      data: {
        kind: "reading",
        contextPayload: { seeded: true } as object,
        constraintConfigVersion: CURRENT_POLICY_VERSION.version,
        attempts: [
          { attemptNumber: 1, modelId: SEED_TAG, rawOutput: { bad: true }, convergenceResults: [], converged: false, feedbackForRetry: "policy violation (seeded sample)" },
        ] as object,
        finalStatus: "fail_closed",
      },
    });
    await prisma.reading.create({
      data: {
        userId: user.id,
        featureSnapshotId: captureIds.faceSnap[1]!,
        harnessRunId: failedRun.id,
        status: "failed_closed",
        platformSurface: "web",
        locale: "zh_CN",
      },
    });
    summary.readings++;

    // paid + pending orders with ledger entries
    const paidOrder = await prisma.order.create({
      data: {
        userId: user.id,
        tradeNo: `${SEED_TAG}${Date.now().toString(36)}${i}a`,
        sku: "credits.bundle5",
        amount: 3990,
        paymentProvider: pick(["wechat_pay", "alipay"] as const),
        status: "paid",
      },
    });
    await prisma.paymentTransaction.create({
      data: { orderId: paidOrder.id, providerRef: `${SEED_TAG}-txn-${i}`, status: "paid", reconciledAt: new Date() },
    });
    await prisma.creditLedgerEntry.create({
      data: { userId: user.id, delta: 5, reason: "purchase", orderId: paidOrder.id },
    });
    await prisma.order.create({
      data: {
        userId: user.id,
        tradeNo: `${SEED_TAG}${Date.now().toString(36)}${i}b`,
        sku: "credits.single",
        amount: 990,
        paymentProvider: "alipay",
        status: "pending",
      },
    });
    summary.orders += 2;
    summary.ledger += 1; // only the paid order grants credits; the pending one has no ledger row
  }

  // cross-user compatibility reports covering all 7 modes (+hand dimension on some)
  const allFaceSnaps = await prisma.landmarkFeatureSnapshot.findMany({
    where: { capture: { kind: "face", userId: { in: (await prisma.user.findMany({ where: { phoneHash: { startsWith: SEED_TAG } } })).map((u) => u.id) } } },
    include: { capture: true },
  });
  for (let m = 0; m < MODES.length; m++) {
    const mode = MODES[m]!;
    const a = allFaceSnaps[m % allFaceSnaps.length]!;
    const b = allFaceSnaps[(m + 3) % allFaceSnaps.length]!;
    if (a.id === b.id) continue;
    const withHands = m % 2 === 0;
    const output = compatibilityOutput(mode, withHands);
    const run = await prisma.harnessRun.create({
      data: {
        kind: "compatibility",
        contextPayload: { seeded: true, relationshipMode: mode } as object,
        constraintConfigVersion: CURRENT_POLICY_VERSION.version,
        attempts: [{ attemptNumber: 1, modelId: SEED_TAG, rawOutput: output, convergenceResults: [], converged: true }] as object,
        finalStatus: "succeeded",
      },
    });
    await prisma.compatibilityReport.create({
      data: {
        userId: a.capture.userId,
        personASnapshotId: a.id,
        personBSnapshotId: b.id,
        relationshipMode: mode,
        harnessRunId: run.id,
        output: output as object,
        status: "succeeded",
        locale: "zh_CN",
      },
    });
    summary.reports++;
  }

  console.log("seeded:", summary);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
