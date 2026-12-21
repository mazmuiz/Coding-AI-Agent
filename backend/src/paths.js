import path from 'node:path';
export function safeResolve(root, relative) {
  if (typeof relative !== 'string' || !relative || relative.includes('\0')) throw new Error('Invalid path');
  const normalized = relative.replaceAll('\\','/');
  if (normalized.startsWith('/') || normalized.split('/').some(x => x === '..')) throw new Error('Path traversal blocked');
  const full = path.resolve(root, normalized);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path traversal blocked');
  return full;
}
