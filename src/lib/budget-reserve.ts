export function parseTokenCount(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function planBudget(
  today: number | null,
  limit: number | null,
  allocation: number | null,
  reserve: number | null,
) {
  if (today === null || limit === null || allocation === null || reserve === null ||
    [today, limit, allocation, reserve].some((value) => !Number.isSafeInteger(value) || value < 0) ||
    limit === 0) return null;
  const projected = today + allocation;
  const total = projected + reserve;
  if (!Number.isSafeInteger(total)) return null;
  return { projected, reserve, total, headroom: limit - total };
}
