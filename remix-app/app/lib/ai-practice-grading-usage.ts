export const AI_PRACTICE_DAILY_LIMIT = 2;
export const AI_PRACTICE_TIME_ZONE = "Asia/Ho_Chi_Minh";

function getVietnamTimeParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: AI_PRACTICE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: Number(value("hour")),
    minute: Number(value("minute")),
    second: Number(value("second")),
  };
}

export function getVietnamUsageDate(date = new Date()): string {
  const { year, month, day } = getVietnamTimeParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function millisecondsUntilVietnamMidnight(date = new Date()): number {
  const { year, month, day, hour, minute, second } = getVietnamTimeParts(date);
  const currentLocalTime = Date.UTC(year, month - 1, day, hour, minute, second);
  const nextLocalMidnight = Date.UTC(year, month - 1, day + 1);
  return Math.max(1, nextLocalMidnight - currentLocalTime - date.getUTCMilliseconds());
}
