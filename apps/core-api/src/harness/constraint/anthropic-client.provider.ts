import { Inject, Injectable, Optional } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import { requireProviderConfig } from "@mianxiang/config";

export const ANTHROPIC_CLIENT_TOKEN = "ANTHROPIC_CLIENT_TOKEN";

export interface StructuredToolSchema {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

/**
 * Constraint layer's model boundary. Schema-constrains Anthropic's output via
 * forced tool-use so the model cannot return free-form text. Fails closed
 * (ConfigurationRequiredError, from @mianxiang/config) if ANTHROPIC_API_KEY
 * is not configured — never falls back to a mock/canned response.
 */
@Injectable()
export class AnthropicClientProvider {
  private client: Anthropic | undefined;

  constructor(@Optional() @Inject(ANTHROPIC_CLIENT_TOKEN) private readonly injectedClient?: Anthropic) {}

  private getClient(): Anthropic {
    if (this.injectedClient) return this.injectedClient;
    if (!this.client) {
      const config = requireProviderConfig("anthropic", process.env);
      this.client = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
    }
    return this.client;
  }

  async generateStructured(
    systemPrompt: string,
    userMessage: string,
    toolSchema: StructuredToolSchema,
    modelOverride?: string,
  ): Promise<unknown> {
    const config = requireProviderConfig("anthropic", process.env);
    const client = this.getClient();

    const response = await client.messages.create({
      model: modelOverride ?? config.ANTHROPIC_NARRATIVE_MODEL,
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      tools: [
        {
          name: toolSchema.name,
          description: toolSchema.description,
          input_schema: toolSchema.input_schema as Anthropic.Tool.InputSchema,
        },
      ],
      tool_choice: { type: "tool", name: toolSchema.name },
    });

    const toolUseBlock = response.content.find((block) => block.type === "tool_use");
    if (!toolUseBlock || !("input" in toolUseBlock)) {
      throw new Error("Anthropic response did not contain a tool_use block despite forced tool_choice");
    }
    return (toolUseBlock as { input: unknown }).input;
  }

  get maxAttempts(): number {
    return requireProviderConfig("anthropic", process.env).HARNESS_MAX_ATTEMPTS;
  }

  get policyModel(): string {
    return requireProviderConfig("anthropic", process.env).ANTHROPIC_POLICY_MODEL;
  }

  get narrativeModel(): string {
    return requireProviderConfig("anthropic", process.env).ANTHROPIC_NARRATIVE_MODEL;
  }
}
