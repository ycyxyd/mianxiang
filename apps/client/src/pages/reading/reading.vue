<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import type { ReadingOutput } from "@mianxiang/schema";
import { useCopy } from "../../i18n";

const copy = useCopy();
const output = ref<ReadingOutput | null>(null);

const TONE_LABEL: Record<string, string> = {
  strength: "优势",
  growth_area: "成长",
  neutral_observation: "观察",
};

onShow(() => {
  const raw = uni.getStorageSync("mx-last-reading") as string;
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as { output: ReadingOutput | null };
    output.value = parsed.output;
  } catch {
    output.value = null;
  }
});

function onRestart() {
  uni.reLaunch({ url: "/pages/index/index" });
}
</script>

<template>
  <view class="reading">
    <template v-if="output">
      <view class="summary-card">
        <view class="summary-seal">解</view>
        <text class="summary-text">{{ output.summary }}</text>
      </view>

      <view v-for="(trait, i) in output.traits" :key="i" class="trait-card">
        <view class="trait-head">
          <text class="trait-title">{{ trait.title }}</text>
          <view class="trait-tone" :class="trait.tone">{{ TONE_LABEL[trait.tone] ?? trait.tone }}</view>
        </view>
        <text class="trait-narrative">{{ trait.narrative }}</text>
        <text class="trait-refs">依据：{{ trait.sourceFeatureRefs.join("、") }}</text>
      </view>

      <text class="disclaimer">{{ output.disclaimer }}</text>
    </template>

    <template v-else>
      <text class="empty">{{ copy.configurationErrorBody }}</text>
    </template>

    <button class="cta" @click="onRestart">再来一次</button>
  </view>
</template>

<style scoped lang="scss">
.reading {
  min-height: 100vh;
  padding: 48rpx 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 32rpx;
  background: $mx-paper;
}

.summary-card {
  background: linear-gradient(135deg, #2a231e 0%, #1f1a17 100%);
  border-radius: $mx-radius-card;
  padding: 48rpx;
  display: flex;
  gap: 28rpx;
  align-items: flex-start;
  box-shadow: $mx-shadow-card;
}

.summary-seal {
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

.summary-text {
  color: $mx-paper;
  font-size: 30rpx;
  line-height: 1.7;
}

.trait-card {
  background: #fffdf9;
  border-radius: $mx-radius-card;
  border-left: 6rpx solid $mx-gold;
  padding: 40rpx;
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  box-shadow: $mx-shadow-card;
}

.trait-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.trait-title {
  font-size: 32rpx;
  font-weight: 700;
  color: $mx-ink;
}

.trait-tone {
  flex-shrink: 0;
  font-size: 22rpx;
  padding: 4rpx 20rpx;
  border-radius: 999rpx;

  &.strength {
    background: rgba(61, 122, 104, 0.12);
    color: $mx-jade;
  }

  &.growth_area {
    background: rgba(184, 148, 90, 0.16);
    color: #8a6d3b;
  }

  &.neutral_observation {
    background: rgba(31, 26, 23, 0.08);
    color: $mx-ink-soft;
  }
}

.trait-narrative {
  font-size: 28rpx;
  color: $mx-ink-soft;
  line-height: 1.75;
}

.trait-refs {
  font-size: 22rpx;
  color: #a89f92;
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
