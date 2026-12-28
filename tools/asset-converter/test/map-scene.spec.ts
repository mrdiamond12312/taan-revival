import { describe, expect, it } from 'vitest';

import { readTracks } from '../src/map-scene';

const bytes = (hex: string): Buffer => Buffer.from(hex.replaceAll(/\s/g, ''), 'hex');

describe('readTracks', () => {
  it('reads how a train wheel turns around its middle', () => {
    const wheel = bytes(`aa47 c4042b1f 0000 00000000 0200
      00000000 00000000 00000003  50000000 0000b442 00000000
      00 50000000 0000c841 0000c841 00002943 00808c44`);

    expect(readTracks(wheel).turn).toEqual({
      duration: 80,
      keys: [
        { at: 0, value: 0 },
        { at: 80, value: 90 },
      ],
      pivot: { x: 194, y: 1149 },
    });
  });

  it('reads a background that scrolls and sways', () => {
    const background = bytes(`aa47 c1041b1f 0000 00000000 0200
      00000000 00000000 00000000 0000ffff  c4090000 00005cc4 00000000 00000000
      00 c4090000 00005cc4 00000000 00000000 00000000
      d0070000 00000000 00001041  00000000 00000000 00000000`);

    expect(readTracks(background)).toMatchObject({
      move: {
        duration: 2500,
        keys: [
          { at: 0, x: 0, y: 0 },
          { at: 2500, x: -880, y: 0 },
        ],
        sways: [{ period: 2000, x: 0, y: 9 }],
      },
      turn: undefined,
    });
  });
});
