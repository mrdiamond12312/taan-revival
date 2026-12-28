import type { TCharacter } from '@taan/game';
import { describe, expect, it } from 'vitest';

import { describeItem, describeStatus } from '@/pages/match/components/MatchBoard/helpers/describe';

/** Only what counts for a shot. */
const createShooter = (usedItems: string[]) =>
  ({ weaponId: 'cannon', health: 1000, statuses: {}, usedItems }) as unknown as TCharacter;

describe('what a buff tells', () => {
  it('counts the whole shot with all that is used', () => {
    const shooter = createShooter(['power', 'plus1', 'damage50']);
    expect(describeItem('power', shooter)).toEqual([
      'Sát thương 165 → 215',
      'Cả phát bắn: 2 viên, tối đa 645 sát thương',
    ]);
    expect(describeItem('plus1', shooter)[0]).toBe('+1 loạt bắn');
    expect(describeItem('damage50', shooter)[0]).toBe('Sát thương +50%');
  });

  it('tells how much larger the hole of the marbles gets', () => {
    const shooter = { ...createShooter(['damage50']), weaponId: 'marbles' };
    expect(describeItem('damage50', shooter)).toEqual([
      'Hố to hơn 50%',
      'Cả phát bắn: 1 viên, tối đa 150 sát thương',
    ]);
    expect(describeItem('power', shooter)[0]).toBe('Hố to hơn 67%');
  });

  it('says that POWER does nothing for a special shot', () => {
    expect(describeItem('power', createShooter(['power', 'special']))[0]).toBe(
      'Không có tác dụng với đòn đặc biệt',
    );
  });

  it('tells the numbers of a debuff', () => {
    expect(describeStatus('poison', 3)).toEqual([
      '-20 HP mỗi khi đến lượt mình, đến khi còn 200 HP',
      'Còn 3 lượt (tính lượt của mọi người)',
    ]);
  });
});
