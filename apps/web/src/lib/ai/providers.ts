import "server-only";
import type { RegistryModelRow } from "./schemas";

export type ProviderCallResult = {
  rawText: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

export function hasConfiguredProviderSecret(envKeyName: string, provider: RegistryModelRow["provider"]): boolean {
  const key = process.env[envKeyName]?.trim();
  if (!key) return false;
  if (provider === "openai_compatible") {
    return Boolean(process.env.OPENAI_COMPATIBLE_BASE_URL?.trim());
  }
  return true;
}

export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Empty model response");
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

export class ProviderDispatchError extends Error {
  constructor(
    public code: "missing_secret" | "upstream_error" | "invalid_json",
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/**
 * Provider-independent generative AI dispatch (Blueprint §18).
 * Never called from frontend code; reads credentials strictly from server env.
 */
export async function callModelProvider(params: {
  model: RegistryModelRow;
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens?: number;
}): Promise<ProviderCallResult> {
  const { model, systemPrompt, userPrompt } = params;
  const apiKey = process.env[model.env_key_name]?.trim();
  if (!apiKey) {
    throw new ProviderDispatchError("missing_secret", `Missing ${model.env_key_name} on server.`);
  }

  const maxTokens = params.maxOutputTokens ?? 3500;
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);

  try {
    if (model.provider === "openai" || model.provider === "openai_compatible") {
      const baseUrl =
        model.provider === "openai_compatible"
          ? (process.env.OPENAI_COMPATIBLE_BASE_URL ?? "").replace(/\/$/, "")
          : "https://api.openai.com/v1";
      if (!baseUrl) {
        throw new ProviderDispatchError("missing_secret", "Missing OPENAI_COMPATIBLE_BASE_URL on server.");
      }

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: model.model_id,
          temperature: 0.1,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        throw new ProviderDispatchError("upstream_error", `${model.provider} returned HTTP ${res.status}`, res.status);
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      return {
        rawText: json.choices?.[0]?.message?.content ?? "",
        inputTokens: json.usage?.prompt_tokens ?? 0,
        outputTokens: json.usage?.completion_tokens ?? 0,
        latencyMs: Date.now() - started,
      };
    }

    if (model.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: model.model_id,
          max_tokens: maxTokens,
          temperature: 0.1,
          system: `${systemPrompt}\n\nRespond with a single valid JSON object only. Do not include commentary outside JSON.`,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        throw new ProviderDispatchError("upstream_error", `anthropic returned HTTP ${res.status}`, res.status);
      }
      const json = (await res.json()) as {
        content?: { type?: string; text?: string }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = (json.content ?? [])
        .filter((c) => c.type === "text" && c.text)
        .map((c) => c.text)
        .join("\n");
      return {
        rawText: text,
        inputTokens: json.usage?.input_tokens ?? 0,
        outputTokens: json.usage?.output_tokens ?? 0,
        latencyMs: Date.now() - started,
      };
    }

    if (model.provider === "google") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.model_id)}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: maxTokens,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        throw new ProviderDispatchError("upstream_error", `google returned HTTP ${res.status}`, res.status);
      }
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "";
      return {
        rawText: text,
        inputTokens: json.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
        latencyMs: Date.now() - started,
      };
    }

    throw new ProviderDispatchError("upstream_error", `Unsupported provider: ${model.provider}`);
  } finally {
    clearTimeout(timeout);
  }
}
