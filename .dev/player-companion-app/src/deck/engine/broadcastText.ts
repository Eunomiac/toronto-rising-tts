const SMALL_NUMBERS = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function numberInWords(value: number): string {
  if (value < 20) return SMALL_NUMBERS[value] ?? String(value);
  if (value >= 100) return String(value);
  const ones = value % 10;
  return TENS[Math.floor(value / 10)] + (ones ? `-${SMALL_NUMBERS[ones]}` : "");
}

export function sessionName(sessionNum: number): string {
  if (sessionNum === 0) return "Character Creation";
  return `${sessionNum < 0 ? "Pre-Session" : "Session"} ${numberInWords(Math.abs(sessionNum))}`;
}

/**
 * Replace relative session durations with the exact named session
 * (e.g. "until the end of the Session after next" → "until the end of Session Four").
 */
export function resolveBroadcastSession(text: string, sessionNum?: number): string {
  if (sessionNum === undefined) return text;
  return text.replace(
    /\buntil the end of the Session after next\b|\buntil the end of the next Session\b|\bthe Session after next\b|\bthe next Session\b/gi,
    (match) => {
      const offset = /after next/i.test(match) ? 2 : 1;
      const name = sessionName(sessionNum + offset);
      return /^until the end of/i.test(match) ? `until the end of ${name}` : name;
    },
  );
}
