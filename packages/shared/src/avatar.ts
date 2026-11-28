/**
 * Photos and emojis for people and groups. Photos are resized in the browser (square, WebP or JPEG)
 * and served from /api/photos/<token>; the token changes on every upload, so the image can be cached forever.
 */

export const PHOTO_MAX_BYTES = 300 * 1024;
export const PHOTO_SIZE_PX = 320;
export const PHOTO_MIME_TYPES = ['image/webp', 'image/jpeg'] as const;
export type PhotoMimeType = (typeof PHOTO_MIME_TYPES)[number];

export const PHOTO_TOKEN_PATTERN = /^[a-z0-9]{32}$/;

export function photoUrl(token: string | null): string | null {
  return token ? `/api/photos/${token}` : null;
}

/** Suggestions for the picker; any single emoji typed with the keyboard is also accepted. */
export const PERSON_EMOJIS = ['😎', '🤠', '🥳', '😺', '🐶', '🦊', '🐼', '🐸', '🦁', '🐵', '🦄', '🐙', '🌻', '🌵', '⚽', '🎸', '🎮', '🍕', '☕', '🚀'];
export const GROUP_EMOJIS = ['🏠', '🏖️', '✈️', '🍻', '🍕', '🛒', '🎉', '⚽', '🏕️', '🚗', '💼', '🎓', '❤️', '👨‍👩‍👧', '🎂', '🎤', '🏋️', '🐶', '🌎', '💡'];

const PICTOGRAPHIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/** One emoji (a single grapheme, flags and families included) or null. Anything else is rejected. */
export function normalizeEmoji(raw: string | null | undefined): string | null | 'invalid' {
  const text = (raw ?? '').trim();
  if (!text) return null;
  if (text.length > 16 || !PICTOGRAPHIC.test(text)) return 'invalid';
  const graphemes = [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(text)];
  return graphemes.length === 1 ? text : 'invalid';
}

/** Checks the first bytes, so a renamed file can't pretend to be an image. */
export function sniffPhoto(bytes: Uint8Array): PhotoMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}
