import { ChatOpenAI } from "@langchain/openai";
import type { UsageMetadata } from "@langchain/core/messages";
import type { LlmUsage } from "../types.js";

const DEFAULT_MODEL = "gpt-4.1-mini";
const DEFAULT_TIMEOUT_MS = 30_000;

export const MAX_HISTORY_TURNS = 6;
export const MAX_AGENT_STEPS = 5;

export function getConfiguredOpenAiModelName(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

function getOpenAiApiKey(): string {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "AI agent is not configured. Set OPENAI_API_KEY to enable ATS Copilot responses."
    );
  }
  return apiKey;
}

export function createChatModel(temperature: number): ChatOpenAI {
  const timeout = Number(process.env.OPENAI_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  return new ChatOpenAI({
    apiKey: getOpenAiApiKey(),
    model: getConfiguredOpenAiModelName(),
    temperature,
    timeout,
    maxRetries: 2
  });
}

export function usageFromLangChainMessage(
  model: string,
  usage?: UsageMetadata
): LlmUsage | undefined {
  if (!usage) return undefined;
  return {
    model,
    promptTokens: usage.input_tokens ?? 0,
    completionTokens: usage.output_tokens ?? 0,
    totalTokens: usage.total_tokens ?? 0
  };
}
