import { DBCollectionsEnum, getCollection } from "../../models/mongoDb";

import CONFIG from "../../config";
import { Move } from "../../models/types";

/** Approved by Yasser: $20 per rolling 7 days across all moves (DECISIONS.md). */
export const WEEKLY_BUDGET_USD = Number(process.env.OPENROUTER_WEEKLY_BUDGET_USD ?? 20);
export const DESIGN_MODEL = process.env.OPENROUTER_DESIGN_MODEL ?? "google/gemini-2.5-flash";

export const isAiConfigured = () => Boolean(CONFIG.OPENROUTER_API_KEY);

/** Model spend over the last 7 days, from every move's metrics.modelCostUsd. */
export const getWeeklySpendUsd = async (): Promise<number> => {
  const [row] = await getCollection<Move>(DBCollectionsEnum.moves)
    .aggregate<{ total: number }>([
      { $match: { updatedAt: { $gte: new Date(Date.now() - 7 * 864e5) } } },
      { $group: { _id: null, total: { $sum: "$metrics.modelCostUsd" } } },
    ])
    .toArray();
  return row?.total ?? 0;
};

export class BudgetExceededError extends Error {
  constructor(spent: number) {
    super(`OpenRouter weekly budget reached ($${spent.toFixed(2)} of $${WEEKLY_BUDGET_USD})`);
    this.name = "BudgetExceededError";
  }
}

export type ChatContent = string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

export interface ChatResult {
  content: string;
  costUsd: number;
  model: string;
}

/** One chat completion via OpenRouter, refusing to run when the weekly budget is spent. */
export const chat = async (
  messages: { role: "system" | "user"; content: ChatContent }[],
  { model = DESIGN_MODEL, maxTokens = 2000, json = true } = {},
): Promise<ChatResult> => {
  if (!isAiConfigured()) throw new Error("OpenRouter is not configured");
  const spent = await getWeeklySpendUsd();
  if (spent >= WEEKLY_BUDGET_USD) throw new BudgetExceededError(spent);

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CONFIG.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": CONFIG.APP_URL,
      "X-Title": "Hopover",
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.1,
      usage: { include: true },
      ...(json && { response_format: { type: "json_object" } }),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`OpenRouter ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const data = (await response.json()) as any;
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    costUsd: Number(data.usage?.cost ?? 0),
    model: data.model ?? model,
  };
};
