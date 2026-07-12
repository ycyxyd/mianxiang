<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import {
  createOrder,
  getCreditsBalance,
  getPaymentOptions,
  type PaymentOptions,
} from "../../api/client";
import { currentSurface, useCopy } from "../../i18n";
import { useSessionStore } from "../../stores/session";

/**
 * Credits purchase page — app/web surfaces (excluded from the mp-weixin
 * bundle; the mini program gets JSAPI payment with WeChat login in Phase 3).
 * The backend's payment-availability matrix decides which channels this
 * surface may offer; H5 flows redirect to the provider-hosted cashier.
 */
const copy = useCopy();
const session = useSessionStore();

const balance = ref<number | null>(null);
const options = ref<PaymentOptions | null>(null);
const selectedSku = ref<string | null>(null);
const busy = ref(false);
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);

/** WeChat policy blocks virtual-goods payment inside iOS mini-program
 *  clients — the purchase UI is hidden there rather than faked. */
const iosMpPaymentBlocked = ref(false);
// #ifdef MP-WEIXIN
iosMpPaymentBlocked.value = uni.getSystemInfoSync().platform === "ios";
// #endif

async function refreshBalance() {
  if (!session.token) return;
  const result = await getCreditsBalance(session.token);
  if (result.kind === "ok") balance.value = result.data.balance;
}

onShow(async () => {
  errorMessage.value = null;
  if (!session.token) return;

  const [balanceResult, optionsResult] = await Promise.all([
    getCreditsBalance(session.token),
    getPaymentOptions(session.token, currentSurface()),
  ]);

  if (balanceResult.kind === "ok") balance.value = balanceResult.data.balance;
  if (optionsResult.kind === "ok") {
    options.value = optionsResult.data;
    selectedSku.value = optionsResult.data.skus[0]?.sku ?? null;
  } else {
    errorMessage.value =
      optionsResult.kind === "configuration_required" ? copy.configurationErrorBody : optionsResult.message;
  }
});

function formatPrice(amountCents: number): string {
  return `¥${(amountCents / 100).toFixed(2)}`;
}

async function pay(provider: "wechat_pay" | "alipay", flow: "jsapi" | "h5" | "page") {
  if (!session.token || !selectedSku.value || busy.value) return;
  busy.value = true;
  errorMessage.value = null;
  successMessage.value = null;

  const order = await createOrder({ token: session.token, sku: selectedSku.value, provider, flow });
  busy.value = false;

  if (order.kind !== "ok") {
    errorMessage.value = order.kind === "configuration_required" ? copy.configurationErrorBody : order.message;
    return;
  }

  // #ifdef MP-WEIXIN
  // JSAPI: the backend returned the ready-to-use wx.requestPayment parameter
  // set (signed server-side against the merchant key).
  const jsapi = order.data.credentials.payload;
  uni.requestPayment({
    provider: "wxpay",
    timeStamp: jsapi.timeStamp ?? "",
    nonceStr: jsapi.nonceStr ?? "",
    package: jsapi.package ?? "",
    signType: (jsapi.signType ?? "RSA") as "MD5",
    paySign: jsapi.paySign ?? "",
    success: () => {
      successMessage.value = "✓";
      // The credit lands when the signature-verified notify arrives — give
      // the webhook a moment, then refresh the balance.
      setTimeout(() => void refreshBalance(), 2500);
    },
    fail: (err) => {
      if (!String(err.errMsg ?? "").includes("cancel")) {
        errorMessage.value = copy.configurationErrorBody;
      }
    },
  });
  return;
  // #endif

  // #ifdef H5
  const redirect = order.data.credentials.payload.cashier_url ?? order.data.credentials.payload.h5_url;
  if (redirect) {
    window.location.href = redirect;
    return;
  }
  // #endif
  errorMessage.value = copy.configurationErrorBody;
}
</script>

<template>
  <view class="credits">
    <view class="balance-card">
      <text class="balance-label">{{ copy.creditsBalanceLabel }}</text>
      <text class="balance-value">{{ balance ?? "—" }}</text>
    </view>

    <text class="title">{{ copy.purchaseTitle }}</text>

    <view v-if="options" class="skus">
      <view
        v-for="sku in options.skus"
        :key="sku.sku"
        class="sku"
        :class="{ active: selectedSku === sku.sku }"
        @click="selectedSku = sku.sku"
      >
        <text class="sku-credits">×{{ sku.credits }}</text>
        <text class="sku-price">{{ formatPrice(sku.amountCents) }}</text>
      </view>
    </view>

    <view v-if="options && !iosMpPaymentBlocked" class="channels">
      <button
        v-for="channel in options.channels"
        :key="channel.provider + channel.flow"
        class="cta"
        :class="{ alipay: channel.provider === 'alipay' }"
        :disabled="busy || !selectedSku"
        @click="pay(channel.provider, channel.flow)"
      >
        {{ channel.provider === "alipay" ? "支付宝" : "微信支付" }} · {{ copy.purchaseCta }}
      </button>
    </view>
    <text v-if="iosMpPaymentBlocked" class="ios-blocked">{{ copy.iosPurchaseBlockedHint }}</text>

    <text v-if="successMessage" class="success">{{ successMessage }}</text>
    <text v-if="errorMessage" class="error">{{ errorMessage }}</text>
    <text class="footer">{{ copy.disclaimerFooter }}</text>
  </view>
</template>

<style scoped lang="scss">
.credits {
  min-height: 100vh;
  padding: 48rpx 40rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 36rpx;
  background: $mx-paper;
}

.balance-card {
  background: linear-gradient(135deg, #2a231e 0%, #1f1a17 100%);
  border-radius: $mx-radius-card;
  box-shadow: $mx-shadow-card;
  padding: 40rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.balance-label {
  font-size: 26rpx;
  color: rgba(247, 243, 236, 0.7);
}

.balance-value {
  font-size: 72rpx;
  font-weight: 700;
  color: $mx-gold;
}

.title {
  font-size: 34rpx;
  font-weight: 700;
  color: $mx-ink;
}

.skus {
  display: flex;
  gap: 20rpx;
}

.sku {
  flex: 1;
  background: #fffdf9;
  border: 2rpx solid rgba(184, 148, 90, 0.4);
  border-radius: 20rpx;
  padding: 28rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;

  &.active {
    border-color: $mx-vermilion;
    background: rgba(195, 57, 43, 0.06);
  }
}

.sku-credits {
  font-size: 40rpx;
  font-weight: 700;
  color: $mx-ink;
}

.sku-price {
  font-size: 26rpx;
  color: $mx-vermilion;
  font-weight: 600;
}

.channels {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.cta {
  background: #07c160;
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;
  border-radius: 999rpx;

  &.alipay {
    background: #1677ff;
  }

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

.success {
  color: $mx-jade;
  font-size: 30rpx;
  font-weight: 700;
  text-align: center;
}

.ios-blocked {
  font-size: 24rpx;
  color: $mx-ink-soft;
  text-align: center;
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
