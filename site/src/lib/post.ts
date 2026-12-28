import { NAME, X_NAME } from "./brand.ts";

/** How long X counts a text: 1 for a letter of Latin, Greek, Cyrillic, Hebrew, Arabic and other alphabets up to U+10FF, and 2 for everything else, such as Chinese. */
export const lengthOnX = (s: string) => [...s.normalize("NFC")].reduce((n, c) => { const k = c.codePointAt(0)!; return n + (k <= 0x10ff || (k >= 0x2000 && k <= 0x200d) || (k >= 0x2010 && k <= 0x201f) || (k >= 0x2032 && k <= 0x2037) ? 1 : 2); }, 0);
/** X counts every link as 23, however long it is, and the space before it. */
const LINK = 24, MOST = 280;
/** The words of a post on X. Our name comes last, because X shows a post that begins with one to fewer people. A long text is cut, never our name. */
export function wordsOnX(text: string) {
  const end = ` via ${X_NAME}`, room = MOST - LINK - lengthOnX(end);
  if (lengthOnX(text) <= room) return text + end;
  const kept = [...text];
  while (kept.length && lengthOnX(kept.join("")) > room - lengthOnX("…")) kept.pop();
  return `${kept.join("").trimEnd()}…${end}`;
}
/** Opens X with a post ready to send. Nothing is posted until the person does it. */
export const xPost = (text: string, page: string) => `https://x.com/intent/post?${new URLSearchParams({ text: wordsOnX(text), url: page })}`;

/** Opens LinkedIn's own form for a certificate, filled in. Nothing is saved until the person does it. The fields are the ones LinkedIn describes at addtoprofile.linkedin.com. */
export function toProfile(title: string, page: string, day?: string) {
  const [year, month] = (day ?? "").split("-").map(Number);
  return `https://www.linkedin.com/profile/add?${new URLSearchParams({ startTask: "CERTIFICATION_NAME", name: title, organizationName: NAME, ...(year && month && { issueYear: String(year), issueMonth: String(month) }), certUrl: page })}`;
}
