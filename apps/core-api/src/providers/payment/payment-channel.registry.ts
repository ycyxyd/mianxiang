import { Injectable } from "@nestjs/common";
import type { PaymentProvider, PaymentProviderKind } from "./payment-provider.interface.js";
import { WechatPayProvider } from "./wechat-pay.provider.js";
import { AlipayProvider } from "./alipay.provider.js";

/**
 * Lazily constructs payment providers on first use and caches them.
 *
 * Unlike storage (required by the core capture flow, so it fail-fasts at
 * bootstrap), payment channels are individually optional: a merchant that has
 * onboarded only Alipay must still be able to boot and sell. An unconfigured
 * channel therefore throws ConfigurationRequiredError at the first payment
 * attempt, which ConfigurationErrorFilter maps to the API's structured
 * configuration_required response — a precise setup prompt, never a faked
 * success.
 */
@Injectable()
export class PaymentChannelRegistry {
  private readonly cache = new Map<PaymentProviderKind, PaymentProvider>();

  get(kind: PaymentProviderKind): PaymentProvider {
    const cached = this.cache.get(kind);
    if (cached) return cached;
    const provider: PaymentProvider = kind === "wechat_pay" ? new WechatPayProvider() : new AlipayProvider();
    this.cache.set(kind, provider);
    return provider;
  }
}
