// Finds the `redcell` program for this computer.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function program() {
  const path = fileURLToPath(new URL(`bin/redcell-${process.platform}-${process.arch}`, import.meta.url));
  if (!existsSync(path)) throw new Error(`Red Cell has no ready-made program for ${process.platform} ${process.arch} yet. See https://github.com/Sukhendu2002/redcell to build it.`);
  return path;
}
