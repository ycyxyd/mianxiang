<script setup lang="ts">
import { ref } from "vue";
import { uploadCapture, createReading } from "../../api/client";
import { currentSurface, detectLocale, useCopy } from "../../i18n";
import { useSessionStore } from "../../stores/session";

const copy = useCopy();
const session = useSessionStore();

const previewPath = ref<string | null>(null);
const captureSource = ref<"upload" | "camera">("upload");
const busy = ref(false);
const statusLabel = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

function choosePhoto(source: "album" | "camera") {
  errorMessage.value = null;
  uni.chooseImage({
    count: 1,
    sizeType: ["compressed"],
    sourceType: [source],
    success: (res) => {
      previewPath.value = res.tempFilePaths[0] ?? null;
      captureSource.value = source === "camera" ? "camera" : "upload";
    },
  });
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

  const upload = await uploadCapture({
    token: session.token,
    filePath: previewPath.value,
    consentRecordId: session.consentRecordId,
    platformSurface: currentSurface(),
    captureSource: captureSource.value,
  });

  if (upload.kind !== "ok") {
    busy.value = false;
    statusLabel.value = null;
    errorMessage.value = upload.kind === "configuration_required" ? copy.configurationErrorBody : upload.message;
    return;
  }

  session.lastCaptureId = upload.data.captureId;

  const reading = await createReading({
    token: session.token,
    captureId: upload.data.captureId,
    locale: detectLocale(),
    platformSurface: currentSurface(),
  });

  busy.value = false;
  statusLabel.value = null;

  if (reading.kind !== "ok") {
    errorMessage.value = reading.kind === "configuration_required" ? copy.configurationErrorBody : reading.message;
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
