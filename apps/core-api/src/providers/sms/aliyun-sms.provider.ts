import DysmsapiClient, { SendSmsRequest } from "@alicloud/dysmsapi20170525";
import { Config as OpenApiConfig } from "@alicloud/openapi-client";
import { requireProviderConfig } from "@mianxiang/config";
import type { SmsProvider } from "./sms-provider.interface.js";

/**
 * 阿里云短信 (Aliyun SMS) via the official @alicloud/dysmsapi20170525 SDK —
 * the OTP delivery channel for the phone-registration system on app
 * surfaces (Android/iOS/HarmonyOS/Web). The template referenced by
 * ALIYUN_SMS_TEMPLATE_CODE must accept a `code` parameter.
 */
export class AliyunSmsProvider implements SmsProvider {
  readonly kind = "aliyun" as const;
  private readonly client: DysmsapiClient;
  private readonly signName: string;
  private readonly templateCode: string;

  constructor() {
    const config = requireProviderConfig("sms", process.env);
    this.signName = config.ALIYUN_SMS_SIGN_NAME;
    this.templateCode = config.ALIYUN_SMS_TEMPLATE_CODE;
    this.client = new DysmsapiClient(
      new OpenApiConfig({
        accessKeyId: config.ALIYUN_SMS_ACCESS_KEY_ID,
        accessKeySecret: config.ALIYUN_SMS_ACCESS_KEY_SECRET,
        endpoint: "dysmsapi.aliyuncs.com",
      }),
    );
  }

  async sendOtp(phoneNumber: string, code: string): Promise<void> {
    const response = await this.client.sendSms(
      new SendSmsRequest({
        phoneNumbers: phoneNumber,
        signName: this.signName,
        templateCode: this.templateCode,
        templateParam: JSON.stringify({ code }),
      }),
    );
    if (response.body?.code !== "OK") {
      throw new Error(
        `Aliyun SMS delivery failed for ${phoneNumber.slice(0, 3)}****: ${response.body?.code ?? "no response"} ${response.body?.message ?? ""}`,
      );
    }
  }
}
