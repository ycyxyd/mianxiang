<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import { requestOtp, verifyOtp } from "../../api/client";
import { useCopy } from "../../i18n";
import { useSessionStore } from "../../stores/session";

/**
 * Phone-OTP registration — app/web surfaces only. The weixin-mp build never
 * links here (WeChat identity replaces registration there, Phase 3); the page
 * is also excluded from the mp-weixin bundle via pages.json conditional
 * compilation.
 */
const copy = useCopy();
const session = useSessionStore();

const phone = ref("");
const code = ref("");
const busy = ref(false);
const cooldown = ref(0);
const message = ref<string | null>(null);
const messageIsError = ref(false);
let cooldownTimer: ReturnType<typeof setInterval> | null = null;

const phoneLooksValid = computed(() => /^(\+86)?1[3-9]\d{9}$/.test(phone.value.replace(/[\s-]/g, "")));
const canRequest = computed(() => phoneLooksValid.value && cooldown.value === 0 && !busy.value);
const canSubmit = computed(() => phoneLooksValid.value && /^\d{6}$/.test(code.value) && !busy.value);

function startCooldown(seconds: number) {
  cooldown.value = seconds;
  cooldownTimer = setInterval(() => {
    cooldown.value -= 1;
    if (cooldown.value <= 0 && cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }, 1000);
}

onUnmounted(() => {
  if (cooldownTimer) clearInterval(cooldownTimer);
});

async function onRequestCode() {
  if (!canRequest.value) return;
  busy.value = true;
  message.value = null;
  const result = await requestOtp(phone.value);
  busy.value = false;

  if (result.kind !== "ok") {
    messageIsError.value = true;
    message.value = result.kind === "configuration_required" ? copy.configurationErrorBody : result.message;
    return;
  }
  messageIsError.value = false;
  startCooldown(result.data.cooldownSeconds);
}

async function onSubmit() {
  if (!canSubmit.value) return;
  busy.value = true;
  message.value = null;
  const result = await verifyOtp({
    phone: phone.value,
    code: code.value,
    ...(session.token ? { guestToken: session.token } : {}),
  });
  busy.value = false;

  if (result.kind !== "ok") {
    messageIsError.value = true;
    message.value = result.kind === "configuration_required" ? copy.configurationErrorBody : result.message;
    return;
  }

  session.adoptRegisteredSession(result.data);
  uni.navigateBack();
}
</script>

<template>
  <view class="register">
    <view class="head">
      <view class="head-seal">证</view>
      <text class="title">{{ copy.registerTitle }}</text>
      <text class="subtitle">{{ copy.registerSubtitle }}</text>
    </view>

    <view class="form">
      <input
        v-model="phone"
        class="field"
        type="number"
        :placeholder="copy.registerPhonePlaceholder"
        :disabled="busy"
      />
      <view class="code-row">
        <input
          v-model="code"
          class="field code-field"
          type="number"
          maxlength="6"
          :placeholder="copy.registerCodePlaceholder"
          :disabled="busy"
        />
        <button class="code-button" :disabled="!canRequest" @click="onRequestCode">
          {{ cooldown > 0 ? `${cooldown}s` : copy.registerRequestCode }}
        </button>
      </view>

      <button class="cta" :disabled="!canSubmit" @click="onSubmit">
        {{ busy ? "…" : copy.registerCta }}
      </button>

      <text v-if="message" class="message" :class="{ error: messageIsError }">{{ message }}</text>
    </view>

    <text class="footer">{{ copy.disclaimerFooter }}</text>
  </view>
</template>

<style scoped lang="scss">
.register {
  min-height: 100vh;
  padding: 48rpx 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 48rpx;
  background: $mx-paper;
}

.head {
  padding-top: 40rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
}

.head-seal {
  width: 88rpx;
  height: 88rpx;
  border-radius: 16rpx;
  background: $mx-vermilion;
  color: #fff;
  font-size: 48rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.title {
  font-size: 40rpx;
  font-weight: 700;
  color: $mx-ink;
}

.subtitle {
  font-size: 26rpx;
  color: $mx-ink-soft;
  text-align: center;
  line-height: 1.6;
}

.form {
  background: #fffdf9;
  border-radius: $mx-radius-card;
  box-shadow: $mx-shadow-card;
  padding: 40rpx;
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.field {
  background: $mx-paper;
  border: 2rpx solid rgba(184, 148, 90, 0.4);
  border-radius: 16rpx;
  padding: 20rpx 24rpx;
  font-size: 30rpx;
  color: $mx-ink;
}

.code-row {
  display: flex;
  gap: 16rpx;
}

.code-field {
  flex: 1;
}

.code-button {
  min-width: 200rpx;
  background: #fffdf9;
  color: $mx-vermilion;
  border: 2rpx solid $mx-vermilion;
  border-radius: 16rpx;
  font-size: 26rpx;
  display: flex;
  align-items: center;
  justify-content: center;

  &::after {
    border: none;
  }

  &[disabled] {
    opacity: 0.5;
  }
}

.cta {
  margin-top: 8rpx;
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

.message {
  font-size: 24rpx;
  line-height: 1.6;
  color: $mx-jade;

  &.error {
    color: $mx-vermilion-deep;
  }
}

.footer {
  margin-top: auto;
  font-size: 22rpx;
  color: #a89f92;
  text-align: center;
  line-height: 1.6;
}
</style>
