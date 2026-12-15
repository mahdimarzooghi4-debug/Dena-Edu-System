export const eliteTehranZone = "Asia/Tehran";
export const eliteScheduleCategories = ["educational-support", "business-support", "welfare-support"] as const;

const tehranClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: eliteTehranZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function parseEliteTehranTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "+03:30");
  // Round trip in the named timezone: reject normalized, nonexistent or future
  // offset-changed times rather than save an unintended local clock value.
  return Number.isFinite(parsed.valueOf()) && tehranClock.format(parsed).replace(" ", "T") === value ? parsed : null;
}
