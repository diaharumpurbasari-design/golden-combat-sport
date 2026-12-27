const jakarta = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' });

export function jakartaDate(now: Date = new Date()) {
  return jakarta.format(now);
}

export function addDays(iso: string, days: number) {
  return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
}

export function dateRange(preset: 'today' | '7d' | '30d', now: Date = new Date()) {
  const today = jakartaDate(now);
  return [addDays(today, preset === 'today' ? 0 : preset === '7d' ? -6 : -29), today];
}

export function addMonths(iso: string, months: number) {
  const date = new Date(iso);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function calcAge(birthDate: string, today: string) {
  if (!birthDate || birthDate > today) return 0;
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return years - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
}
