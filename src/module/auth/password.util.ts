import { randomBytes } from 'crypto';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Kuchli tasodifiy parol. Chalkashtiradigan belgilar (0/O, 1/l/I) chiqarib
 * tashlangan — operatorlarga og'zaki yoki qog'ozda uzatish uchun qulay
 * bo'lsin.
 *
 * `Math.random()` emas, `randomBytes` ishlatiladi: birinchisi
 * kriptografik jihatdan oldindan aytib bo'ladigan natija beradi.
 */
export function generatePassword(length = 14): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}
