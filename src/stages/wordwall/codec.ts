import { hash31 } from '../../lib/prng';

/**
 * Decodes the obfuscated word stream produced by `game.wordwall_encode`.
 * Layout per token: [flag][length][utf-8 bytes…], every byte XOR'd with a
 * keystream; decoy tokens (flag & 0x24 === 0x24) are dropped.
 */
export function mix(key: number, t: number, j: number): number {
  return (hash31(key + t * 7919 + j * 104729) >>> 7) & 255;
}

export function decodeWords(key: number, data: string): string[] {
  if (!data) return [];
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const decoder = new TextDecoder();
  const words: string[] = [];
  let i = 0;
  let t = 0;
  while (i + 1 < bytes.length) {
    const flag = bytes[i] ^ mix(key, t, 0);
    const len = bytes[i + 1] ^ mix(key, t, 1);
    const chunk = new Uint8Array(len);
    for (let j = 0; j < len; j++) chunk[j] = bytes[i + 2 + j] ^ mix(key, t, j + 2);
    if ((flag & 36) !== 36) words.push(decoder.decode(chunk));
    i += 2 + len;
    t++;
  }
  return words;
}
