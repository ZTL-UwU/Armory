import { readdir, readFile } from 'node:fs/promises';

/** The trimmed content of a small file, or null when it cannot be read. */
export async function readText(path: string): Promise<string | null> {
  try {
    return (await readFile(path, 'utf8')).trim();
  }
  catch {
    return null;
  }
}

export async function readNumber(path: string): Promise<number | null> {
  const text = await readText(path);
  if (!text)
    return null;
  const value = Number(text);
  return Number.isFinite(value)
    ? value
    : null;
}

export async function listDirectory(path: string): Promise<string[]> {
  try {
    return (await readdir(path)).sort();
  }
  catch {
    return [];
  }
}
