export const SMS_PROVIDER_TOKEN = "SMS_PROVIDER_TOKEN";

export interface SmsProvider {
  readonly kind: "aliyun";

  /** Delivers a one-time verification code. MUST throw when the gateway
   *  reports anything but success — a swallowed delivery failure would leave
   *  the user waiting for a code that never arrives. */
  sendOtp(phoneNumber: string, code: string): Promise<void>;
}
