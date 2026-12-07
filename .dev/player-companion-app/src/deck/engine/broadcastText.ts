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

export function resolveBroadcastSession(text: string, sessionNum?: number): string {
  if (sessionNum === undefined) return text;
  return text.replace(/\bthe Session after next\b|\bthe next Session\b/gi, (duration) => (
    sessionName(sessionNum + (/after next/i.test(duration) ? 2 : 1))
  ));
}
