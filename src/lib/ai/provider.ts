import "server-only";

import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createGateway, type LanguageModel } from "ai";

/**
 * Which AI provider this server uses. Keys are read only here, on the server,
 * and never sent to the browser. Without a key every AI route answers
 * "not set up" instead of pretending to work.
 */
export type AiProviderName = "openai" | "google" | "gateway";

type ModelPair = { main: string; fast: string };

/** Defaults can be overridden with AI_MODEL and AI_MODEL_FAST. */
const DEFAULT_MODELS: Record<AiProviderName, ModelPair> = {
  openai: { main: "gpt-6-astra", fast: "gpt-6-luna" },
  google: { main: "gemini-pro-latest", fast: "gemini-flash-latest" },
  gateway: { main: "openai/gpt-6-astra", fast: "openai/gpt-6-luna" },
};

function env(name: string) {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function hasKey(name: AiProviderName) {
  if (name === "openai") return !!env("OPENAI_API_KEY");
  if (name === "google") return !!env("GOOGLE_GENERATIVE_AI_API_KEY");
  // On Vercel the gateway can authenticate with the deployment's OIDC token.
  return !!env("AI_GATEWAY_API_KEY") || !!env("VERCEL_OIDC_TOKEN");
}

export function configuredAiProvider(): AiProviderName | null {
  const chosen = env("AI_PROVIDER")?.toLowerCase();
  if (chosen === "openai" || chosen === "google" || chosen === "gateway") return hasKey(chosen) ? chosen : null;
  for (const name of ["openai", "google", "gateway"] as const) if (hasKey(name)) return name;
  return null;
}

export class AiUnavailableError extends Error {
  constructor() {
    super("AI isn't set up on this server yet.");
  }
}

/** The language model for a request. "fast" is used for short, cheap jobs such as titles. */
export function aiModel(kind: "main" | "fast" = "main"): LanguageModel {
  const provider = configuredAiProvider();
  if (!provider) throw new AiUnavailableError();
  const defaults = DEFAULT_MODELS[provider];
  const id = kind === "main" ? (env("AI_MODEL") ?? defaults.main) : (env("AI_MODEL_FAST") ?? env("AI_MODEL") ?? defaults.fast);

  if (provider === "openai") return createOpenAI({ apiKey: env("OPENAI_API_KEY") })(id);
  if (provider === "google") return createGoogleGenerativeAI({ apiKey: env("GOOGLE_GENERATIVE_AI_API_KEY") })(id);
  return createGateway({ apiKey: env("AI_GATEWAY_API_KEY") })(id);
}
