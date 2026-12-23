import { join } from 'node:path';
import { readText } from './files.js';

export interface LaptopInfo {
  readonly model: string | null;
  readonly processor: string | null;
  readonly biosVersion: string | null;
  readonly kernel: string | null;
}

export async function readLaptopInfo(root = '/'): Promise<LaptopInfo> {
  const dmi = join(root, 'sys/class/dmi/id');
  const [family, product, board, biosVersion, cpuInfo, kernel] = await Promise.all([
    readText(join(dmi, 'product_family')),
    readText(join(dmi, 'product_name')),
    readText(join(dmi, 'board_name')),
    readText(join(dmi, 'bios_version')),
    readText(join(root, 'proc/cpuinfo')),
    readText(join(root, 'proc/sys/kernel/osrelease')),
  ]);

  const name = family || product;
  return {
    // The product name usually repeats the family around a placeholder, so the family and the board name it best.
    model: name && board && !name.includes(board)
      ? `${name} (${board})`
      : name || board,
    processor: cpuInfo?.match(/^model name\s*:(.+)$/m)?.[1]?.replace(/ w\/ .*$/, '').trim() ?? null,
    biosVersion,
    kernel,
  };
}
