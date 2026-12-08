const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The message a quote came from, whatever its punctuation; the newest if it was said twice. */
export function messageWithQuote<T extends { text: string; at: string }>(messages: T[], quote: string): T | null {
  const wanted = plain(quote);
  if (!wanted) return null;
  return (
    messages
      .filter((m) => plain(m.text).includes(wanted))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null
  );
}
