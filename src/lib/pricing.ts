export interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
}

// USD per million tokens. Unknown models deliberately return null rather than
// inventing a price.
export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-opus-5-5": { inputPerMTok: 5, outputPerMTok: 25 },
  "claude-sonnet-5-5": { inputPerMTok: 3, outputPerMTok: 15 },
  "claude-haiku-5-5": { inputPerMTok: 1, outputPerMTok: 5 },
  "claude-opus-5": { inputPerMTok: 5, outputPerMTok: 25 },
  "claude-sonnet-5": { inputPerMTok: 3, outputPerMTok: 15 },
  "gpt-5.3-codex": { inputPerMTok: 1.25, outputPerMTok: 10 },
  "gpt-5.2": { inputPerMTok: 1.25, outputPerMTok: 10 },
};

export function estimateCostUsd(
  model: string | null | undefined,
  tokensIn: number,
  tokensOut: number,
): number | null {
  if (!model) return null;
  const price = MODEL_PRICES[model];
  if (!price) return null;
  return (tokensIn / 1_000_000) * price.inputPerMTok + (tokensOut / 1_000_000) * price.outputPerMTok;
}