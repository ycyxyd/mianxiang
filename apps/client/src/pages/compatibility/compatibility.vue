<script setup lang="ts">
import { computed, ref } from "vue";
import { createCompatibilityReport, uploadCapture } from "../../api/client";
import { currentSurface, detectLocale, useCopy } from "../../i18n";
import { extractionErrorMessage } from "../../i18n/extraction-errors";
import { useSessionStore } from "../../stores/session";

const copy = useCopy();
const session = useSessionStore();

interface PersonSlot {
  previewPath: string | null;
  captureId: string | null;
  /** Optional palm photo — enables the 掌型互动 dimension when BOTH people provide one. */
  palmPreviewPath: string | null;
  palmCaptureId: string | null;
}

const emptySlot = (): PersonSlot => ({ previewPath: null, captureId: null, palmPreviewPath: null, palmCaptureId: null });
const personA = ref<PersonSlot>(emptySlot());
const personB = ref<PersonSlot>(emptySlot());

type RelationshipMode =
  | "new_acquaintance"
  | "friend"
  | "colleague"
  | "classmate"
  | "romantic"
  | "spouse"
  | "sibling";

/** Declared relation drives the rule engine's dimension weighting server-side. */
const relationshipMode = ref<RelationshipMode>("friend");
const relationshipOptions = computed<Array<{ mode: RelationshipMode; label: string; seal: string }>>(() => [
  { mode: "new_acquaintance", label: copy.relationshipModeNewAcquaintance, seal: "初" },
  { mode: "friend", label: copy.relationshipModeFriend, seal: "友" },
  { mode: "colleague", label: copy.relationshipModeColleague, seal: "同" },
  { mode: "classmate", label: copy.relationshipModeClassmate, seal: "学" },
  { mode: "romantic", label: copy.relationshipModeRomantic, seal: "恋" },
  { mode: "spouse", label: copy.relationshipModeSpouse, seal: "伴" },
  { mode: "sibling", label: copy.relationshipModeSibling, seal: "亲" },
]);

const busy = ref(false);
const statusLabel = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const canAnalyze = computed(() => personA.value.previewPath !== null && personB.value.previewPath !== null && !busy.value);

function choosePhoto(slot: "a" | "b", target: "face" | "palm" = "face") {
  errorMessage.value = null;
  uni.chooseImage({
    count: 1,
    sizeType: ["compressed"],
    sourceType: ["album", "camera"],
    success: (res) => {
      const person = slot === "a" ? personA : personB;
      const path = res.tempFilePaths[0] ?? null;
      if (target === "palm") {
        person.value.palmPreviewPath = path;
        person.value.palmCaptureId = null;
      } else {
        person.value.previewPath = path;
        person.value.captureId = null;
      }
    },
  });
}

async function uploadPhoto(filePath: string, kind: "face" | "palm"): Promise<string | null> {
  if (!session.token || !session.consentRecordId) return null;
  const upload = await uploadCapture({
    token: session.token,
    filePath,
    consentRecordId: session.consentRecordId,
    platformSurface: currentSurface(),
    captureSource: "upload",
    kind,
  });
  if (upload.kind !== "ok") {
    errorMessage.value =
      upload.kind === "configuration_required"
        ? copy.configurationErrorBody
        : extractionErrorMessage(upload.code, upload.message);
    return null;
  }
  return upload.data.captureId;
}

async function uploadSlot(slot: PersonSlot): Promise<string | null> {
  if (slot.captureId) return slot.captureId;
  if (!slot.previewPath) return null;
  return uploadPhoto(slot.previewPath, "face");
}

/** Palms are strictly both-or-neither (the backend rejects one-sided palm data). */
const palmsComplete = computed(
  () => personA.value.palmPreviewPath !== null && personB.value.palmPreviewPath !== null,
);
const palmsPartial = computed(
  () => (personA.value.palmPreviewPath !== null) !== (personB.value.palmPreviewPath !== null),
);

async function onAnalyze() {
  if (!canAnalyze.value) return;
  if (!session.token || !session.consentRecordId) {
    uni.reLaunch({ url: "/pages/index/index" });
    return;
  }

  busy.value = true;
  errorMessage.value = null;
  statusLabel.value = copy.analyzingLabel;

  const captureIdA = await uploadSlot(personA.value);
  if (!captureIdA) {
    busy.value = false;
    statusLabel.value = null;
    return;
  }
  personA.value.captureId = captureIdA;

  const captureIdB = await uploadSlot(personB.value);
  if (!captureIdB) {
    busy.value = false;
    statusLabel.value = null;
    return;
  }
  personB.value.captureId = captureIdB;

  // Optional palm pair (掌型互动维度) — only when both people provided one.
  let palmCaptureIdA: string | undefined;
  let palmCaptureIdB: string | undefined;
  if (palmsComplete.value) {
    const palmA = personA.value.palmCaptureId ?? (await uploadPhoto(personA.value.palmPreviewPath!, "palm"));
    if (!palmA) {
      busy.value = false;
      statusLabel.value = null;
      return;
    }
    personA.value.palmCaptureId = palmA;

    const palmB = personB.value.palmCaptureId ?? (await uploadPhoto(personB.value.palmPreviewPath!, "palm"));
    if (!palmB) {
      busy.value = false;
      statusLabel.value = null;
      return;
    }
    personB.value.palmCaptureId = palmB;
    palmCaptureIdA = palmA;
    palmCaptureIdB = palmB;
  }

  const report = await createCompatibilityReport({
    token: session.token,
    captureIdA,
    captureIdB,
    ...(palmCaptureIdA && palmCaptureIdB ? { palmCaptureIdA, palmCaptureIdB } : {}),
    relationshipMode: relationshipMode.value,
    locale: detectLocale(),
    platformSurface: currentSurface(),
  });

  busy.value = false;
  statusLabel.value = null;

  if (report.kind !== "ok") {
    if (report.kind === "configuration_required") {
      errorMessage.value = copy.configurationErrorBody;
    } else if (report.code === "insufficient_credits") {
      errorMessage.value = copy.insufficientCreditsHint;
      // #ifndef MP-WEIXIN
      uni.navigateTo({ url: "/pages/account/credits" });
      // #endif
    } else if (report.code === "registration_required") {
      errorMessage.value = copy.registrationRequiredHint;
      // #ifndef MP-WEIXIN
      uni.navigateTo({ url: "/pages/account/register" });
      // #endif
    } else {
      errorMessage.value = report.message;
    }
    return;
  }
  if (report.data.status !== "succeeded" || !report.data.output) {
    errorMessage.value = copy.configurationErrorTitle;
    return;
  }

  uni.setStorageSync("mx-last-compatibility", JSON.stringify(report.data));
  uni.navigateTo({ url: "/pages/compatibility/result" });
}
</script>

<template>
  <view class="compat">
    <text class="title">{{ copy.compatibilityEntryTitle }}</text>

    <view class="slots">
      <view class="slot" @click="choosePhoto('a')">
        <image v-if="personA.previewPath" :src="personA.previewPath" mode="aspectFill" class="slot-image" />
        <view v-else class="slot-placeholder">
          <view class="placeholder-frame" />
          <text class="slot-hint">TA · 1</text>
        </view>
      </view>
      <view class="slot-divider">×</view>
      <view class="slot" @click="choosePhoto('b')">
        <image v-if="personB.previewPath" :src="personB.previewPath" mode="aspectFill" class="slot-image" />
        <view v-else class="slot-placeholder">
          <view class="placeholder-frame" />
          <text class="slot-hint">TA · 2</text>
        </view>
      </view>
    </view>

    <view class="palm-row">
      <text class="palm-row-title">{{ copy.palmAddonTitle }}</text>
      <view class="palm-slots">
        <view class="palm-mini" @click="choosePhoto('a', 'palm')">
          <image v-if="personA.palmPreviewPath" :src="personA.palmPreviewPath" mode="aspectFill" class="palm-mini-image" />
          <text v-else class="palm-mini-seal">掌 1</text>
        </view>
        <view class="palm-mini" @click="choosePhoto('b', 'palm')">
          <image v-if="personB.palmPreviewPath" :src="personB.palmPreviewPath" mode="aspectFill" class="palm-mini-image" />
          <text v-else class="palm-mini-seal">掌 2</text>
        </view>
      </view>
      <text class="palm-row-hint">{{ palmsPartial ? "两人都需要提供掌心照片才会计入该维度" : copy.palmAddonHint }}</text>
    </view>

    <view class="mode-section">
      <text class="mode-prompt">{{ copy.relationshipModePrompt }}</text>
      <view class="mode-grid">
        <view
          v-for="option in relationshipOptions"
          :key="option.mode"
          class="mode"
          :class="{ active: relationshipMode === option.mode }"
          @click="relationshipMode = option.mode"
        >
          <text class="mode-seal">{{ option.seal }}</text>
          <text class="mode-label">{{ option.label }}</text>
        </view>
      </view>
    </view>

    <button class="cta" :disabled="!canAnalyze" @click="onAnalyze">
      {{ busy ? statusLabel ?? "…" : copy.compatibilityEntryCta }}
    </button>

    <text v-if="errorMessage" class="error">{{ errorMessage }}</text>
    <text class="footer">{{ copy.compatibilityLowScoreReassurance }}</text>
  </view>
</template>

<style scoped lang="scss">
.compat {
  min-height: 100vh;
  padding: 48rpx 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 40rpx;
  background: $mx-paper;
}

.title {
  font-size: 36rpx;
  font-weight: 700;
  color: $mx-ink;
}

.slots {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.slot {
  flex: 1;
  height: 420rpx;
  border-radius: $mx-radius-card;
  overflow: hidden;
  background: #fffdf9;
  border: 2rpx dashed rgba(184, 148, 90, 0.6);
  box-shadow: $mx-shadow-card;
  display: flex;
  align-items: center;
  justify-content: center;
}

.slot-image {
  width: 100%;
  height: 100%;
}

.slot-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
}

.placeholder-frame {
  width: 140rpx;
  height: 180rpx;
  border: 4rpx solid rgba(184, 148, 90, 0.5);
  border-radius: 70rpx 70rpx 56rpx 56rpx;
}

.slot-hint {
  font-size: 24rpx;
  color: #a89f92;
}

.slot-divider {
  font-size: 48rpx;
  color: $mx-vermilion;
  font-weight: 700;
}

.palm-row {
  background: #fffdf9;
  border: 2rpx solid rgba(184, 148, 90, 0.35);
  border-radius: 20rpx;
  padding: 24rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.palm-row-title {
  font-size: 26rpx;
  font-weight: 700;
  color: $mx-ink;
}

.palm-slots {
  display: flex;
  gap: 16rpx;
}

.palm-mini {
  flex: 1;
  height: 140rpx;
  border: 2rpx dashed rgba(184, 148, 90, 0.5);
  border-radius: 14rpx;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.palm-mini-image {
  width: 100%;
  height: 100%;
}

.palm-mini-seal {
  font-size: 26rpx;
  font-weight: 700;
  color: $mx-gold;
}

.palm-row-hint {
  font-size: 20rpx;
  color: $mx-ink-soft;
  line-height: 1.5;
}

.mode-section {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.mode-prompt {
  font-size: 28rpx;
  font-weight: 600;
  color: $mx-ink;
}

.mode-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.mode {
  flex: 0 0 calc(25% - 12rpx);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
  padding: 18rpx 0 14rpx;
  border-radius: 20rpx;
  background: #fffdf9;
  border: 2rpx solid rgba(184, 148, 90, 0.4);
  color: $mx-ink-soft;

  &.active {
    background: $mx-vermilion;
    border-color: $mx-vermilion;
    color: #fff;
    font-weight: 600;

    .mode-seal {
      border-color: rgba(255, 255, 255, 0.7);
      color: #fff;
    }
  }
}

.mode-seal {
  width: 48rpx;
  height: 48rpx;
  border: 2rpx solid $mx-vermilion;
  border-radius: 10rpx;
  color: $mx-vermilion;
  font-size: 28rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mode-label {
  font-size: 22rpx;
  line-height: 1.2;
}

.cta {
  background: $mx-vermilion;
  color: #fff;
  font-size: 32rpx;
  font-weight: 600;
  border-radius: 999rpx;

  &::after {
    border: none;
  }

  &[disabled] {
    opacity: 0.5;
  }
}

.error {
  color: $mx-vermilion-deep;
  font-size: 26rpx;
  line-height: 1.6;
}

.footer {
  margin-top: auto;
  font-size: 22rpx;
  color: #a89f92;
  text-align: center;
  line-height: 1.6;
}
</style>
