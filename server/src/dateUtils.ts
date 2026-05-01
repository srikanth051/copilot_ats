const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function todayIsoDate(): string {
  const mocked = process.env.MOCK_TODAY?.trim();
  if (mocked && DATE_PATTERN.test(mocked)) {
    return mocked;
  }

  return toIsoDate(new Date());
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIsoDate: string, days: number): string {
  const [year, month, day] = baseIsoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

export function normalizeDateInput(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === "today") return todayIsoDate();
  if (normalized === "tomorrow") return addDaysIso(todayIsoDate(), 1);
  if (normalized === "yesterday") return addDaysIso(todayIsoDate(), -1);
  if (DATE_PATTERN.test(normalized)) return normalized;
  return undefined;
}

export function humanDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(year, month - 1, day));
}

export function daysAgoIso(days: number): string {
  return addDaysIso(todayIsoDate(), -Math.max(0, days));
}
