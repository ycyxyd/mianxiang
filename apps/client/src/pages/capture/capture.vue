<script setup lang="ts">
import { ref } from "vue";
import { uploadCapture, createReading } from "../../api/client";
import { currentSurface, detectLocale, useCopy } from "../../i18n";
import { extractionErrorMessage } from "../../i18n/extraction-errors";
import { requestResultReadySubscription } from "../../push/subscribe";
import { useSessionStore } from "../../stores/session";

const copy = useCopy();
const session = useSessionStore();

const previewPath = ref<string | null>(null);
const captureSource = ref<"upload" | "camera">("upload");
/** Optional palm photo for the combined face+palm (手面相合参) reading. */
const palmPreviewPath = ref<string | null>(null);
const palmCaptureSource = ref<"upload" | "camera">("upload");
const busy = ref(false);
const statusLabel = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

function choosePhoto(source: "album" | "camera", target: "face" | "palm" = "face") {
  errorMessage.value = null;
  uni.chooseImage({
    count: 1,
    sizeType: ["compressed"],
    sourceType: [source],
    success: (res) => {
      const path = res.tempFilePaths[0] ?? null;
      if (target === "palm") {
        palmPreviewPath.value = path;
        palmCaptureSource.value = source === "camera" ? "camera" : "upload";
      } else {
        previewPath.value = path;
        captureSource.value = source === "camera" ? "camera" : "upload";
      }
    },
  });
}

function handleFailure(result: { kind: string; message?: string; code?: string }) {
  if (result.kind === "configuration_required") {
    errorMessage.value = copy.configurationErrorBody;
    return;
  }
  if (result.code === "registration_required") {
    errorMessage.value = copy.registrationRequiredHint;
    // #ifndef MP-WEIXIN
    uni.navigateTo({ url: "/pages/account/register" });
    // #endif
    return;
  }
  if (result.code === "insufficient_credits") {
    errorMessage.value = copy.insufficientCreditsHint;
    // #ifndef MP-WEIXIN
    uni.navigateTo({ url: "/pages/account/credits" });
    // #endif
    return;
  }
  errorMessage.value = extractionErrorMessage(result.code, result.message ?? copy.configurationErrorBody);
}

async function onAnalyze() {
  if (!previewPath.value) return;
  if (!session.token || !session.consentRecordId) {
    errorMessage.value = copy.consentBody;
    uni.navigateBack();
    return;
  }

  busy.value = true;
  errorMessage.value = null;
  statusLabel.value = copy.analyzingLabel;

  // MP only: one-time subscribe-message grant must follow the user gesture.
  requestResultReadySubscription(session.token);

  const upload = await uploadCapture({
    token: session.token,
    filePath: previewPath.value,
    consentRecordId: session.consentRecordId,
    platformSurface: currentSurface(),
    captureSource: captureSource.value,
    kind: "face",
  });

  if (upload.kind !== "ok") {
    busy.value = false;
    statusLabel.value = null;
    handleFailure(upload);
    return;
  }

  session.lastCaptureId = upload.data.captureId;

  let palmCaptureId: string | undefined;
  if (palmPreviewPath.value) {
    const palmUpload = await uploadCapture({
      token: session.token,
      filePath: palmPreviewPath.value,
      consentRecordId: session.consentRecordId,
      platformSurface: currentSurface(),
      captureSource: palmCaptureSource.value,
      kind: "palm",
    });
    if (palmUpload.kind !== "ok") {
      busy.value = false;
      statusLabel.value = null;
      handleFailure(palmUpload);
      return;
    }
    palmCaptureId = palmUpload.data.captureId;
  }

  const reading = await createReading({
    token: session.token,
    captureId: upload.data.captureId,
    ...(palmCaptureId ? { palmCaptureId } : {}),
    locale: detectLocale(),
    platformSurface: currentSurface(),
  });

  busy.value = false;
  statusLabel.value = null;

  if (reading.kind !== "ok") {
    handleFailure(reading);
    return;
  }
  if (reading.data.status !== "succeeded" || !reading.data.output) {
    errorMessage.value = copy.configurationErrorTitle + "：" + (copy.configurationErrorBody ?? "");
    return;
  }

  uni.setStorageSync("mx-last-reading", JSON.stringify(reading.data));
  uni.navigateTo({ url: "/pages/reading/reading" });
}
</script>

<template>
  <view class="capture">
    <text class="title">{{ copy.captureTitle }}</text>

    <view class="preview" @click="choosePhoto('album')">
      <image v-if="previewPath" :src="previewPath" mode="aspectFill" class="preview-image" />
      <view v-else class="preview-placeholder">
        <view class="placeholder-frame" />
        <text class="placeholder-hint">点按选择照片</text>
      </view>
    </view>

    <view class="actions">
      <button class="secondary" :disabled="busy" @click="choosePhoto('album')">相册选择</button>
      <button class="secondary" :disabled="busy" @click="choosePhoto('camera')">拍摄照片</button>
    </view>

    <view class="palm-addon">
      <view class="palm-head">
        <text class="palm-title">{{ copy.palmAddonTitle }}</text>
        <text v-if="palmPreviewPath" class="palm-clear" @click="palmPreviewPath = null">✕</text>
      </view>
      <text class="palm-hint">{{ copy.palmAddonHint }}</text>
      <view class="palm-slot" @click="choosePhoto('album', 'palm')">
        <image v-if="palmPreviewPath" :src="palmPreviewPath" mode="aspectFill" class="palm-image" />
        <view v-else class="palm-placeholder">
          <text class="palm-seal">掌</text>
          <text class="placeholder-hint">{{ copy.palmCaptureTitle }}</text>
        </view>
      </view>
    </view>

    <button class="cta" :disabled="!previewPath || busy" @click="onAnalyze">
      {{ busy ? statusLabel ?? "…" : copy.captureCta }}
    </button>

    <text v-if="errorMessage" class="error">{{ errorMessage }}</text>
    <text class="footer">{{ copy.disclaimerFooter }}</text>
  </view>
</template>

<style scoped lang="scss">
.capture {
  min-height: 100vh;
  padding: 48rpx 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 36rpx;
  background: $mx-paper;
}

.title {
  font-size: 36rpx;
  font-weight: 700;
  color: $mx-ink;
}

.preview {
  height: 640rpx;
  border-radius: $mx-radius-card;
  overflow: hidden;
  background: #fffdf9;
  box-shadow: $mx-shadow-card;
  border: 2rpx dashed rgba(184, 148, 90, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-image {
  width: 100%;
  height: 100%;
}

.preview-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24rpx;
}

.placeholder-frame {
  width: 220rpx;
  height: 280rpx;
  border: 4rpx solid rgba(184, 148, 90, 0.5);
  border-radius: 110rpx 110rpx 90rpx 90rpx;
}

.placeholder-hint {
  font-size: 26rpx;
  color: #a89f92;
}

.actions {
  display: flex;
  gap: 24rpx;

  .secondary {
    flex: 1;
    background: #fffdf9;
    color: $mx-ink;
    border: 2rpx solid rgba(184, 148, 90, 0.5);
    border-radius: 999rpx;
    font-size: 28rpx;

    &::after {
      border: none;
    }
  }
}

.palm-addon {
  background: #fffdf9;
  border-radius: $mx-radius-card;
  border: 2rpx solid rgba(184, 148, 90, 0.35);
  padding: 28rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.palm-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.palm-title {
  font-size: 28rpx;
  font-weight: 700;
  color: $mx-ink;
}

.palm-clear {
  color: #a89f92;
  font-size: 28rpx;
  padding: 0 8rpx;
}

.palm-hint {
  font-size: 22rpx;
  color: $mx-ink-soft;
  line-height: 1.6;
}

.palm-slot {
  height: 240rpx;
  border-radius: 20rpx;
  overflow: hidden;
  border: 2rpx dashed rgba(184, 148, 90, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.palm-image {
  width: 100%;
  height: 100%;
}

.palm-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.palm-seal {
  width: 56rpx;
  height: 56rpx;
  border: 3rpx solid $mx-gold;
  border-radius: 12rpx;
  color: $mx-gold;
  font-size: 32rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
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
