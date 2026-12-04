import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateInviteCode(): string {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += ALPHABET[bytes[i] % ALPHABET.length];
    part2 += ALPHABET[bytes[i + 4] % ALPHABET.length];
  }
  return `TOG-${part1}-${part2}`;
}
