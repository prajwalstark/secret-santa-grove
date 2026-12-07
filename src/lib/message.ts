export function formatExchangeDate(date: string | null): string {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function buildMessage(opts: {
  name: string;
  exchange: string;
  link: string;
  budget: string;
  date: string | null;
}): string {
  const parts = [`Hi ${opts.name}! Open your Secret Santa match for ${opts.exchange}: ${opts.link}.`];
  if (opts.budget.trim()) parts.push(`Budget: ${opts.budget.trim()}.`);
  const d = formatExchangeDate(opts.date);
  if (d) parts.push(`Exchange: ${d}.`);
  parts.push("Keep it secret!");
  return parts.join(" ");
}
