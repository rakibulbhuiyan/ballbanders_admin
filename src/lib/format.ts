const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** US cents as dollars: 145000 is "$1,450", 1050 is "$10.50". */
export function money(cents: number) {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}

/** The other way round: "$1,050.50" is 105050. Null when it is not an amount. */
export function parseMoney(text: string) {
  const value = text.replace(/[$,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(value)
    ? Math.round(Number(value) * 100)
    : null;
}

/** "640 KB" or "1.2 MB" */
export function fileSize(bytes: number) {
  const kb = Math.ceil(bytes / 1024);
  return kb < 1024 ? `${kb} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

/** "1 player", "3 players", "2 matches". */
export function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "R-1045", "R-1045 and R-1046", "1, 2, and 3". */
export function listLabel(items: (string | number)[]) {
  return new Intl.ListFormat('en-US').format(items.map(String));
}

/** "Oct 20" */
export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/** "Sat, Oct 24" or "Saturday, Oct 24" */
export function dayLabel(date: Date | string, weekday: 'short' | 'long') {
  return new Date(date).toLocaleDateString('en-US', {
    weekday,
    month: 'short',
    day: 'numeric',
  });
}

/** The value of a date field: "2026-10-24" is "Sat, Oct 24, 2026", or without the year. */
export function dateFieldLabel(date: string, withYear = false) {
  // No time zone in the text: it is read as the viewer's own midnight, so the day stays.
  const day = new Date(`${date}T00:00`);
  const label = dayLabel(day, 'short');
  return withYear ? `${label}, ${day.getFullYear()}` : label;
}

/** The value of a time field: "15:30" is "3:30 PM". */
export function timeFieldLabel(time: string) {
  return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * "Thu, Oct 22 · 11:20 AM", in the viewer's time zone: for when something was sent, paid or
 * approved. A match has its own labels from the API, in the time zone of its event.
 */
export function dateTimeLabel(iso: string) {
  const time = new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${dayLabel(iso, 'short')} · ${time}`;
}

/** "5 min ago", "4 h ago", "Yesterday", "3 days ago". */
export function timeAgo(iso: string, now = new Date()) {
  const then = new Date(iso);
  const elapsed = now.getTime() - then.getTime();
  if (elapsed < MINUTE) return 'Just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;

  const midnight = (date: Date) => new Date(date).setHours(0, 0, 0, 0);
  // Rounded: a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((midnight(now) - midnight(then)) / DAY);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

/** An alert's age, as the API writes it: "12 min ago", "1 h ago", "Yesterday", "Oct 21". */
export function noticeTime(iso: string, now = new Date()) {
  const then = new Date(iso);
  const elapsed = now.getTime() - then.getTime();
  if (elapsed < DAY) return timeAgo(iso, now);
  if (elapsed < 2 * DAY) return 'Yesterday';
  return then.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(then.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** "Link expires in 5h", "Link expires in 20m" or "Link expired". */
export function linkExpiry(iso: string, now = new Date()) {
  const left = new Date(iso).getTime() - now.getTime();
  if (left <= 0) return 'Link expired';
  return left < HOUR
    ? `Link expires in ${Math.ceil(left / MINUTE)}m`
    : `Link expires in ${Math.floor(left / HOUR)}h`;
}

/** "46 h left" or "20 min left" */
export function timeLeft(iso: string, now = new Date()) {
  const left = new Date(iso).getTime() - now.getTime();
  return left < HOUR
    ? `${Math.max(1, Math.ceil(left / MINUTE))} min left`
    : `${Math.floor(left / HOUR)} h left`;
}

/** "Good morning", "Good afternoon" or "Good evening". */
export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** "Match 1" or "Matches 2 and 3" */
export const matchNames = (matches: { match_number: number }[]) =>
  `${matches.length === 1 ? 'Match' : 'Matches'} ${listLabel(matches.map((m) => m.match_number))}`;

/** "Matches 1–3" for a run, else "Matches 1 and 3", or "Match 2". */
export function matchesLabel(matches: { match_number: number }[]) {
  const numbers = matches.map((match) => match.match_number);
  if (numbers.length === 1) return `Match ${numbers[0]}`;
  const inARow = numbers.every(
    (n, index) => index === 0 || n === numbers[index - 1]! + 1,
  );
  return `Matches ${inARow ? `${numbers[0]}–${numbers.at(-1)}` : listLabel(numbers)}`;
}
