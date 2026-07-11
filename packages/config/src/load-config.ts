import { z } from "zod";
import { envSchema, providerEnvSchemas, type AppEnv } from "./env-schema.js";
import { ConfigurationRequiredError } from "./configuration-required-error.js";

function missingKeysFromError(err: z.ZodError): string[] {
  const keys = new Set<string>();
  for (const issue of err.issues) {
    const key = issue.path[0];
    if (typeof key === "string") keys.add(key);
  }
  return [...keys];
}

/**
 * Validates the full process environment at process bootstrap (fail-fast),
 * never at request time. A missing/invalid provider config throws
 * ConfigurationRequiredError naming exactly which variables are absent,
 * matching the "no silent mock fallback" project rule.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = envSchema.safeParse(env);
  if (result.success) return result.data;

  // Re-validate against each provider sub-schema individually so the error
  // names the specific provider domain that's unconfigured, not just "env invalid".
  for (const [provider, schema] of Object.entries(providerEnvSchemas)) {
    const providerResult = schema.safeParse(env);
    if (!providerResult.success) {
      throw new ConfigurationRequiredError(provider, missingKeysFromError(providerResult.error));
    }
  }

  throw new ConfigurationRequiredError("app", missingKeysFromError(result.error));
}

/**
 * Validates only a single provider domain's config. Used by provider factories
 * so an unrelated missing var (e.g. Alipay) never blocks a feature that only
 * needs another provider (e.g. SMS OTP) to be configured.
 */
export function requireProviderConfig<K extends keyof typeof providerEnvSchemas>(
  provider: K,
  env: NodeJS.ProcessEnv = process.env,
): z.infer<(typeof providerEnvSchemas)[K]> {
  const schema = providerEnvSchemas[provider];
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new ConfigurationRequiredError(provider, missingKeysFromError(result.error));
  }
  return result.data as z.infer<(typeof providerEnvSchemas)[K]>;
}
