import { VIETNAMESE } from '@/constants/vietnamese';

export type TText = keyof typeof VIETNAMESE;
export type TLanguage = 'vi' | 'en';

const LANGUAGE_KEY = 'language';

/** Vietnamese unless the player chose otherwise: the words in the original's pictures are. */
export const language: TLanguage =
  typeof localStorage !== 'undefined' && localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'vi';

/** Loads the page again, as a language is only chosen once. */
export const setLanguage = (next: TLanguage): void => {
  localStorage.setItem(LANGUAGE_KEY, next);
  location.reload();
};

const PATTERNS: [RegExp, string][] = [
  [/^Damage \+(\d+)%$/, 'Sát thương +$1%'],
  [/^Invalid (.+)$/, 'Dữ liệu không hợp lệ: $1'],
  [/^Could not load (.+)$/, 'Không tải được $1'],
];

/** A text that comes from elsewhere, such as the server. An unknown one stays as it is. */
export const translateMessage = (message: string): string => {
  if (language === 'en') return message;
  const known: Partial<Record<string, string>> = VIETNAMESE;
  const pattern = PATTERNS.find(([test]) => test.test(message));
  return known[message] ?? (pattern ? message.replace(...pattern) : message);
};

export const t = (text: TText, values: Record<string, string | number> = {}): string =>
  translateMessage(text).replace(/\{(\w+)\}/g, (placeholder, key: string) =>
    String(values[key] ?? placeholder),
  );
