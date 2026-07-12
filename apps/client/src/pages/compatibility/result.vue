<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import type { CompatibilityOutput } from "@mianxiang/schema";
import { useCopy } from "../../i18n";

const copy = useCopy();
const output = ref<CompatibilityOutput | null>(null);

const DIMENSION_LABEL: Record<string, string> = {
  wuxing_cycle: "五行互动",
  santing_balance: "气质均衡",
  temperament_complement: "性情互补",
  wuxing_hand_cycle: "掌型互动",
};

const MODE_SEAL: Record<string, string> = {
  new_acquaintance: "初",
  friend: "谊",
  colleague: "同",
  classmate: "学",
  romantic: "缘",
  spouse: "伴",
  sibling: "亲",
};

onShow(() => {
  const raw = uni.getStorageSync("mx-last-compatibility") as string;
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as { output: CompatibilityOutput | null };
    output.value = parsed.output;
  } catch {
    output.value = null;
  }
});

function scorePercent(score: number): string {
  return `${Math.round(score * 100)}%`;
}

function onRestart() {
  uni.navigateBack();
}
</script>

<template>
  <view class="result">
    <template v-if="output">
      <view class="overall-card">
        <view class="overall-seal">{{ MODE_SEAL[output.relationshipMode] ?? "合" }}</view>
        <text class="overall-text">{{ output.overallNarrative }}</text>
      </view>

      <view v-for="(dim, i) in output.dimensions" :key="i" class="dim-card">
        <view class="dim-head">
          <text class="dim-title">{{ DIMENSION_LABEL[dim.dimension] ?? dim.dimension }}</text>
          <text class="dim-score">{{ scorePercent(dim.signalScore) }}</text>
        </view>
        <view class="dim-bar">
          <view class="dim-bar-fill" :style="{ width: scorePercent(dim.signalScore) }" />
        </view>
        <text class="dim-narrative">{{ dim.narrative }}</text>
      </view>

      <view class="closing-card">
        <text class="closing-text">{{ output.constructiveClosing }}</text>
      </view>

      <text class="disclaimer">{{ output.disclaimer }}</text>
    </template>

    <template v-else>
      <text class="empty">{{ copy.configurationErrorBody }}</text>
    </template>

    <button class="cta" @click="onRestart">{{ copy.compatibilityEntryCta }}</button>
  </view>
</template>

<style scoped lang="scss">
.result {
  min-height: 100vh;
  padding: 48rpx 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 32rpx;
  background: $mx-paper;
}

.overall-card {
  background: linear-gradient(135deg, #2a231e 0%, #1f1a17 100%);
  border-radius: $mx-radius-card;
  padding: 48rpx;
  display: flex;
  gap: 28rpx;
  align-items: flex-start;
  box-shadow: $mx-shadow-card;
}

.overall-seal {
  flex-shrink: 0;
  width: 72rpx;
  height: 72rpx;
  background: $mx-vermilion;
  border-radius: 12rpx;
  color: #fff;
  font-size: 40rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.overall-text {
  color: $mx-paper;
  font-size: 30rpx;
  line-height: 1.7;
}

.dim-card {
  background: #fffdf9;
  border-radius: $mx-radius-card;
  border-left: 6rpx solid $mx-gold;
  padding: 40rpx;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  box-shadow: $mx-shadow-card;
}

.dim-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dim-title {
  font-size: 32rpx;
  font-weight: 700;
  color: $mx-ink;
}

.dim-score {
  font-size: 30rpx;
  font-weight: 700;
  color: $mx-vermilion;
}

.dim-bar {
  height: 12rpx;
  border-radius: 999rpx;
  background: $mx-paper-warm;
  overflow: hidden;
}

.dim-bar-fill {
  height: 100%;
  border-radius: 999rpx;
  background: linear-gradient(90deg, $mx-gold, $mx-vermilion);
}

.dim-narrative {
  font-size: 28rpx;
  color: $mx-ink-soft;
  line-height: 1.75;
}

.closing-card {
  background: rgba(61, 122, 104, 0.08);
  border: 2rpx solid rgba(61, 122, 104, 0.3);
  border-radius: $mx-radius-card;
  padding: 40rpx;
}

.closing-text {
  font-size: 28rpx;
  color: $mx-jade;
  line-height: 1.75;
}

.disclaimer {
  font-size: 22rpx;
  color: #a89f92;
  line-height: 1.6;
  text-align: center;
}

.empty {
  padding: 120rpx 0;
  text-align: center;
  color: $mx-ink-soft;
  font-size: 28rpx;
}

.cta {
  margin-top: auto;
  background: $mx-vermilion;
  color: #fff;
  font-size: 32rpx;
  font-weight: 600;
  border-radius: 999rpx;

  &::after {
    border: none;
  }
}
</style>
