import { expect, it } from 'vitest';

import { parseButton, parseDigits } from '../src/ui-layout';

it('finds the picture for each state of a button, past leftover bytes', () => {
  const xml = `<button>
    <tex name='x' width='83' height='22'/>
    <arrange x='0' y='0' width='83' height='22' row='4'/>
    <normal ani='0 3' loop='true' slice='50'/>
    <mouseover ani='1'/><pressed ani='2'/><disabled ani='5'/>
  </button>\u0000junk'`;
  expect(parseButton(xml)).toEqual({
    texture: 'x',
    left: 0,
    width: 83,
    height: 22,
    rows: [0, 1, 2, 5],
  });
  expect(() => parseButton('<button/>')).toThrow('No <arrange>');
});

it('finds each digit, in the order the file has them', () => {
  const xml = `<valdigit>
    <map cnt='3' v='1 36' str='10.'
      u0='2 26' u1='30 44'
      u2='48 72'/>
  </valdigit>`;
  expect(parseDigits(xml)).toEqual({
    top: 1,
    bottom: 36,
    glyphs: [
      { character: '1', left: 2, right: 26 },
      { character: '0', left: 30, right: 44 },
      { character: '.', left: 48, right: 72 },
    ],
  });
});
