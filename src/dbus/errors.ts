/** The part of an error worth showing: its message, without the prefix GDBus puts before it. */
export function describeError(error: unknown): string {
  const message = error instanceof Error
    ? error.message
    : String(error);
  return message.replace(/^GDBus\.Error:[\w.]+:\s*/, '').trim() || 'Unknown error';
}
