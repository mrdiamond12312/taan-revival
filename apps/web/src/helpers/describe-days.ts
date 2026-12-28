import { t } from '@/helpers/translate';

const HOUR = 3_600_000;

/** How long a purchase lasts. */
export const describeDays = (days?: number): string =>
  days === undefined ? t('Forever') : t('{count} days', { count: days });

/** Undefined for what never runs out. */
export const describeTimeLeft = (
  expiresAt: string | null | undefined,
  now = Date.now(),
): string | undefined => {
  if (!expiresAt) return undefined;
  const hours = Math.max(1, Math.ceil((Date.parse(expiresAt) - now) / HOUR));
  return hours > 24
    ? t('{count} days left', { count: Math.ceil(hours / 24) })
    : t('{count} hours left', { count: hours });
};
