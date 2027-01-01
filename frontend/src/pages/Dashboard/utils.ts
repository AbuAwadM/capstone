/** Round axis values from 0 to at or above `max`, in steps of 1, 2 or 5 × a power of ten. */
export function axisTicks(max: number, steps = 4): number[] {
  const rough = Math.max(max, 1) / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const factor = [1, 2, 5, 10].find((f) => f * power >= rough) ?? 10;
  // Amounts are whole numbers, so never step by less than 1.
  const step = Math.max(factor * power, 1);
  const count = Math.max(Math.ceil(max / step), 1);
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

const compactPrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

const wholePrice = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** An axis label: "$2,000", or "$20K" on an axis that reaches $10,000. */
export function formatAxisPrice(value: number, axisMax: number): string {
  return (axisMax >= 10_000 ? compactPrice : wholePrice).format(value);
}

/** "2026-11-24" → "Nov 24" */
export function formatDay(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/** 1, "order" → "1 order"; 2, "order" → "2 orders" */
export function countOf(count: number, noun: string): string {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}
