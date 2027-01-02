// The store API answers in English. On the Arabic site its messages are looked up
// here by their English words, where {} stands for the part that changes (a price, a number).

export type Problems = { /** For a message with no translation. */ other: string; /** The same, beside a field of a form. */ field: string; known: Record<string, string> };

const pattern = (english: string) => new RegExp(`^${english.split("{}").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`);

/** `words` is null in English, where the API's own message is shown. */
export function translateProblem(message: string, words: Problems | null, isField = false): string {
  if (!words) return message;
  for (const [english, translated] of Object.entries(words.known)) {
    const found = pattern(english).exec(message);
    if (!found) continue;
    let next = 1;
    return translated.replaceAll("{}", () => `\u2068${found[next++] ?? ""}\u2069`);
  }
  return isField ? words.field : words.other;
}
