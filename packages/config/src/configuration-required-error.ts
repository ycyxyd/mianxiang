/**
 * Thrown instead of falling back to a mock/demo implementation whenever a real
 * integration (Anthropic, WeChat, Alipay, JPush, Aliyun SMS/OSS, ...) is missing
 * its required environment configuration. Callers must surface `guidance` to the
 * operator/user rather than swallowing it into a fake-success path.
 */
export class ConfigurationRequiredError extends Error {
  readonly provider: string;
  readonly missingVars: string[];
  readonly guidance: string;

  constructor(provider: string, missingVars: string[]) {
    const guidance = `${provider} is not configured. Set the following environment variable(s) before this feature can run: ${missingVars.join(", ")}. See .env.example and docs/deployment-runbook.md.`;
    super(guidance);
    this.name = "ConfigurationRequiredError";
    this.provider = provider;
    this.missingVars = missingVars;
    this.guidance = guidance;
  }
}
