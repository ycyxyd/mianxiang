<script setup lang="ts">
import { computed, ref } from "vue";
import { useCopy } from "../../i18n";
import { useSessionStore } from "../../stores/session";

const copy = useCopy();
const session = useSessionStore();
const consenting = ref(false);
const consentError = ref<string | null>(null);

/** Banner/slider 内容：宣传应用特色（产品需求：BANNER 和 SLIDER 宣传特色）。
 *  引用的 key 全部来自 resolveCopy，在 weixin-mp 构建下自动切换为合规文案。 */
const slides = computed(() => [
  { title: copy.onboardingTitle, subtitle: copy.onboardingSubtitle, seal: "识" },
  { title: copy.readingResultTitle, subtitle: copy.disclaimerFooter, seal: "相" },
  { title: copy.compatibilityEntryTitle, subtitle: copy.compatibilityLowScoreReassurance, seal: "合" },
]);

async function startFlow(url: string) {
  consenting.value = true;
  consentError.value = null;
  const ok = await session.ensureConsent();
  consenting.value = false;
  if (!ok) {
    consentError.value = session.lastError ?? copy.configurationErrorBody;
    return;
  }
  uni.navigateTo({ url });
}

const onStart = () => startFlow("/pages/capture/capture");
const onStartCompatibility = () => startFlow("/pages/compatibility/compatibility");
</script>

<template>
  <view class="landing">
    <view class="hero">
      <view class="hero-seal">{{ copy.appName.slice(0, 1) }}</view>
      <text class="hero-title">{{ copy.appName }}</text>
    </view>

    <swiper class="banner" circular autoplay :interval="4500" indicator-dots indicator-active-color="#c3392b">
      <swiper-item v-for="(slide, i) in slides" :key="i">
        <view class="slide">
          <view class="slide-seal">{{ slide.seal }}</view>
          <text class="slide-title">{{ slide.title }}</text>
          <text class="slide-subtitle">{{ slide.subtitle }}</text>
        </view>
      </swiper-item>
    </swiper>

    <view class="consent-card">
      <text class="consent-title">{{ copy.consentTitle }}</text>
      <text class="consent-body">{{ copy.consentBody }}</text>
      <button class="cta" :disabled="consenting" @click="onStart">
        {{ consenting ? "…" : copy.consentAccept }}
      </button>
      <button class="cta secondary-cta" :disabled="consenting" @click="onStartCompatibility">
        {{ copy.compatibilityEntryCta }}
      </button>
      <text v-if="consentError" class="error">{{ consentError }}</text>
    </view>

    <text class="footer">{{ copy.disclaimerFooter }}</text>
  </view>
</template>

<style scoped lang="scss">
.landing {
  min-height: 100vh;
  padding: 0 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #2a231e 0%, #1f1a17 32%, $mx-paper 32.1%, $mx-paper 100%);
}

.hero {
  padding: 120rpx 0 48rpx;
  display: flex;
  align-items: center;
  gap: 24rpx;
}

.hero-seal {
  width: 88rpx;
  height: 88rpx;
  border-radius: 16rpx;
  background: $mx-vermilion;
  color: #fff;
  font-size: 52rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 0 0 4rpx rgba(255, 255, 255, 0.25);
}

.hero-title {
  color: $mx-paper;
  font-size: 40rpx;
  font-weight: 600;
  letter-spacing: 2rpx;
}

.banner {
  height: 420rpx;
  border-radius: $mx-radius-card;
  overflow: hidden;
  box-shadow: $mx-shadow-card;
}

.slide {
  height: 100%;
  padding: 56rpx 48rpx;
  box-sizing: border-box;
  background:
    radial-gradient(circle at 88% 12%, rgba(195, 57, 43, 0.12), transparent 42%),
    linear-gradient(135deg, #fffdf9 0%, $mx-paper-warm 100%);
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  border: 2rpx solid rgba(184, 148, 90, 0.35);
  border-radius: $mx-radius-card;
}

.slide-seal {
  width: 72rpx;
  height: 72rpx;
  border: 3rpx solid $mx-vermilion;
  border-radius: 12rpx;
  color: $mx-vermilion;
  font-size: 40rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.slide-title {
  font-size: 40rpx;
  font-weight: 700;
  color: $mx-ink;
  line-height: 1.35;
}

.slide-subtitle {
  font-size: 26rpx;
  color: $mx-ink-soft;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}

.consent-card {
  margin-top: 48rpx;
  background: #fffdf9;
  border-radius: $mx-radius-card;
  box-shadow: $mx-shadow-card;
  padding: 48rpx;
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.consent-title {
  font-size: 34rpx;
  font-weight: 700;
  color: $mx-ink;
}

.consent-body {
  font-size: 26rpx;
  color: $mx-ink-soft;
  line-height: 1.7;
}

.cta {
  margin-top: 12rpx;
  background: $mx-vermilion;
  color: #fff;
  font-size: 32rpx;
  font-weight: 600;
  border-radius: 999rpx;
  padding: 8rpx 0;

  &::after {
    border: none;
  }

  &[disabled] {
    opacity: 0.6;
  }
}

.secondary-cta {
  margin-top: 0;
  background: #fffdf9;
  color: $mx-vermilion;
  border: 2rpx solid $mx-vermilion;
}

.error {
  color: $mx-vermilion-deep;
  font-size: 24rpx;
  line-height: 1.6;
}

.footer {
  margin-top: auto;
  padding-top: 48rpx;
  font-size: 22rpx;
  color: #a89f92;
  text-align: center;
  line-height: 1.6;
}
</style>
