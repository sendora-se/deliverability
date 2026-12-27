const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// The zones with a name in RFC 5322, in hours from UTC. Any other name, such as CET,
// leaves the hour a guess.
const ZONES = new Map([
  ['z', 0],
  ['ut', 0],
  ['utc', 0],
  ['gmt', 0],
  ['est', -5],
  ['edt', -4],
  ['cst', -6],
  ['cdt', -5],
  ['mst', -7],
  ['mdt', -6],
  ['pst', -8],
  ['pdt', -7],
]);

const MAIL_DATE =
  /^(?:[a-z]+,? ?)?(?<day>\d{1,2}) (?<month>[a-z]{3})[a-z]* (?<year>\d{2,4}) (?<hour>\d{1,2}):(?<minute>\d{2})(?::(?<second>\d{2})(?:\.\d+)?)? ?(?<zone>[+-]\d{4}|[a-z]+)/i;

// A server written in Go may print its time so, as SendGrid's do.
const GO_DATE =
  /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2}) (?<hour>\d{2}):(?<minute>\d{2}):(?<second>\d{2})(?:\.\d+)? (?<zone>[+-]\d{4})/;

function monthOf(text: string): number {
  return /^\d/.test(text) ? Number(text) - 1 : MONTHS.indexOf(text.toLowerCase());
}

// RFC 5322 §4.3 says how to read a year of two or three digits.
function yearOf(text: string): number {
  if (text.length === 4) {
    return Number(text);
  }
  return Number(text) + (text.length === 2 && Number(text) < 50 ? 2000 : 1900);
}

function minutesFromUtc(zone: string): number | undefined {
  if (/^[+-]/.test(zone)) {
    const minutes = Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3));
    return zone.startsWith('-') ? -minutes : minutes;
  }
  const hours = ZONES.get(zone.toLowerCase());
  return hours === undefined ? undefined : hours * 60;
}

/**
 * Reads the date that a text begins with, as milliseconds since 1970. Gives null if there is none,
 * or if its zone is unknown, since the time could then be hours wrong.
 */
export function readDate(text: string): number | null {
  const { groups } = MAIL_DATE.exec(text) ?? GO_DATE.exec(text) ?? {};
  if (groups === undefined) {
    return null;
  }
  const { year = '', month = '', day = '', hour = '', minute = '', second = '0' } = groups;
  const offset = minutesFromUtc(groups.zone ?? '');
  const midnight = new Date(Date.UTC(yearOf(year), monthOf(month), Number(day)));
  const isReal =
    midnight.getUTCMonth() === monthOf(month) &&
    Number(hour) < 24 &&
    Number(minute) < 60 &&
    Number(second) <= 60;
  if (!isReal || offset === undefined) {
    return null;
  }
  const minutes = Number(hour) * 60 + Number(minute) - offset;
  return midnight.getTime() + (minutes * 60 + Number(second)) * 1000;
}
