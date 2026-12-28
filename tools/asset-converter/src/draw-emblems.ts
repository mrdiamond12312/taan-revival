/*
 * What appears in the ring of runes before a special shot. The original's are grinning demons that hold the
 * weapon: thick lines of light, hatched shades, blank eyes. Drawn in a square of 512, by lightness: what
 * is white shines, what is grey is faint light, and each part hides what is behind it.
 */
const FILL = '#4d4d4d';
const part = (path: string, fill = FILL, width = 5.5) =>
  `<path d="${path}" fill="${fill}" stroke="#fff" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const line = (path: string, width = 4) =>
  `<path d="${path}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const hatch = (path: string) => line(path, 2.6);
const shine = (path: string) => `<path d="${path}" fill="#fff"/>`;
const at = (x: number, y: number, turn: number, content: string, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${content}</g>`;
const mirrored = (content: string) =>
  `${content}<g transform="translate(512 0) scale(-1 1)">${content}</g>`;

const DARK = '#0c0c0c';

/** Points up from its root. */
const FEATHER = `${part('M0 0 C-30 -40 -30 -110 -4 -158 C26 -116 30 -44 0 0Z')}${line('M0 -4 C-4 -50 -4 -100 -4 -138', 3)}${hatch('M-4 -40 L-20 -58 M-4 -62 L-22 -82 M-4 -84 L-19 -104 M0 -44 L18 -62 M-1 -68 L18 -88 M-2 -92 L14 -110')}`;

/** A horned ghost that lounges in the bend of its boomerang, one leg over the other. */
export const BOOMERANG_EMBLEM = `
  ${at(112, 296, -52, FEATHER, 0.72)}${at(100, 322, -84, FEATHER, 0.62)}${at(400, 296, 52, FEATHER, 0.72)}${at(412, 322, 84, FEATHER, 0.62)}
  ${part('M286 398 C322 440 372 452 398 424 C416 402 404 380 386 386 L396 362 L424 380 L446 376 L432 402 C424 460 350 486 268 424Z')}
  ${part('M30 262 C44 242 72 244 88 258 L222 352 Q256 374 290 352 L424 258 C440 244 468 242 482 262 C496 284 484 304 466 316 L312 424 C274 450 238 450 200 424 L46 316 C28 304 16 284 30 262Z', '#5a5a5a', 6.5)}
  ${mirrored(`${line('M66 326 L104 270', 4)}${hatch('M52 284 L66 294 M60 270 L76 282 M46 298 L58 306 M124 306 L176 342 M116 330 L160 360 M146 340 L190 370')}`)}
  ${line('M232 368 L280 436 M280 368 L232 436 M220 376 L268 442 M292 376 L244 442', 5)}
  ${part('M62 222 C48 188 66 150 104 146 L128 170 C104 182 104 204 122 222 L150 250 L122 272 C96 262 72 246 62 222Z')}
  ${part('M150 226 C196 214 262 238 290 290 C304 322 298 352 268 366 C222 376 168 338 146 290 C138 262 138 238 150 226Z')}
  ${hatch('M156 300 C172 326 194 344 218 354 M172 298 C186 320 206 336 228 346 M254 290 C262 304 264 318 260 332')}
  ${line('M206 306 C210 312 216 314 222 310', 3.5)}
  ${part('M244 338 C262 300 312 256 352 248 C376 246 384 266 372 280 C350 304 316 330 296 362 C278 376 246 364 244 338Z')}
  ${part('M340 262 C334 290 344 322 364 346 L346 372 C356 392 392 388 412 372 C416 358 402 350 390 352 C384 322 380 292 378 268 C372 246 346 244 340 262Z')}
  ${part('M262 352 C290 322 340 318 388 322 L402 296 C420 286 438 306 436 330 C432 348 418 352 406 348 C366 362 318 376 280 378 C260 374 254 364 262 352Z')}
  ${hatch('M282 362 C314 350 350 344 384 340 M358 270 C356 288 360 306 368 322')}
  ${part('M108 110 C80 92 74 52 98 24 C100 54 120 72 150 80Z')}${part('M208 74 C240 62 262 34 256 0 C284 26 284 74 246 108Z')}
  ${hatch('M92 50 L104 46 M94 68 L112 60 M102 86 L124 72 M270 32 L256 32 M268 54 L250 48 M258 76 L238 64')}
  ${part('M92 158 C86 102 124 66 176 66 C232 66 268 104 264 158 C260 212 224 242 178 242 C130 240 98 210 92 158Z')}
  ${shine('M112 140 C130 130 158 146 168 168 C146 178 118 168 112 140Z M244 140 C226 130 198 146 188 168 C210 178 238 168 244 140Z')}
  ${line('M104 122 C128 116 154 130 172 152 M252 122 C228 116 202 130 184 152', 6)}
  ${part('M110 178 C144 198 212 198 246 178 C242 212 216 230 178 230 C140 230 114 212 110 178Z', DARK, 5)}
  ${shine('M116 183 L128 206 L140 190Z M144 191 L156 212 L168 193Z M188 193 L200 212 L212 191Z M216 190 L228 206 L240 183Z M150 226 L162 208 L174 229Z M182 229 L194 208 L206 226Z')}
  ${part('M60 214 C46 204 48 186 62 182 C62 168 80 162 90 172 C102 166 114 178 110 192 C112 210 98 224 84 222 C74 226 66 222 60 214Z', FILL, 5)}${line('M64 184 L78 194 M90 174 L92 190', 3.5)}`;

const CELL = 30;
/** A cell of the old game, by its column and row in the well. */
const cell = (column: number, row: number, fill = '#5a5a5a') => {
  const [left, top] = [256 + (column - 8.5) * CELL, 6 + row * CELL];
  const [end, bottom] = [left + CELL, top + CELL];
  return `${part(`M${left} ${top} H${end} V${bottom} H${left}Z`, fill, 4)}${line(`M${left + 7} ${bottom - 7} V${top + 7} H${end - 7}`, 2.5)}`;
};
/** Each `#` is a cell; `o` is one of the brighter ones. */
const drawCells = (rows: string[], column: number, row: number) =>
  rows
    .flatMap((cells, y) =>
      Array.from(cells).map((kind, x) =>
        kind === '#' || kind === 'o'
          ? cell(column + x, row + y, kind === 'o' ? '#a0a0a0' : '#5a5a5a')
          : '',
      ),
    )
    .join('');
const INVADER = [
  'oo.........oo',
  '.##.......##.',
  '...#######...',
  '.###########.',
  '#############',
  '#############',
  '#############',
  '#.#########.#',
  '#.#########.#',
  '#.#########.#',
  '...##...##...',
  '.oo.......oo.',
];
/** A saucer that has just let go of a brick, around the origin. */
const SAUCER = `${part('M-28 -6 C-28 -44 28 -44 28 -6Z', '#8a8a8a', 5)}${part('M-62 4 C-46 -12 46 -12 62 4 C46 22 -46 22 -62 4Z', '#5a5a5a', 5)}${[-36, -12, 12, 36].map((x) => `<circle cx="${x}" cy="5" r="6" fill="#fff"/>`).join('')}${line('M-16 22 L-22 34 M16 22 L22 34', 4)}`;
/** What has piled up in the well, with one gap for the long brick. */
const PILE = ['oo..........oo', 'o##.oo...##.oo', '###oo#..o###o#', 'oo###oo.##oo##'];

/** An invader made of bricks that grins over a well that is filling up, with more bricks on their way. */
export const INVADER_EMBLEM = `
  ${line('M46 150 V486 H466 V150', 7)}
  ${at(256, 48, 0, SAUCER)}
  ${drawCells(INVADER, 2, 0.8)}
  <g transform="translate(0 -20)">
  ${mirrored(`${part('M150 176 L238 214 L238 244 L212 258 L170 244 L150 214Z', '#fff', 5)}<rect x="196" y="216" width="24" height="26" fill="${DARK}"/>${line('M138 160 L244 206', 9)}`)}
  ${part('M150 270 H362 V300 H332 V330 H302 V346 H210 V330 H180 V300 H150Z', DARK, 6)}
  ${shine('M160 275 H184 L172 298Z M192 275 H216 L204 298Z M224 275 H248 L236 298Z M264 275 H288 L276 298Z M296 275 H320 L308 298Z M328 275 H352 L340 298Z M212 341 L224 320 L236 341Z M244 341 L256 320 L268 341Z M276 341 L288 320 L300 341Z')}
  </g>
  ${drawCells(PILE, 1.5, 12)}`;

const eyeball = (x: number, y: number, radius: number, turn: number) =>
  at(
    x,
    y,
    turn,
    `<circle r="${radius}" fill="#666" stroke="#fff" stroke-width="5"/><ellipse cx="${radius * 0.3}" rx="${radius * 0.36}" ry="${radius * 0.5}" fill="#fff"/><ellipse cx="${radius * 0.34}" rx="${radius * 0.1}" ry="${radius * 0.4}" fill="${DARK}"/>${hatch(`M${-radius * 0.75} ${-radius * 0.3} L${-radius * 0.3} ${-radius * 0.12} M${-radius * 0.8} ${radius * 0.15} L${-radius * 0.35} ${radius * 0.1} M${-radius * 0.5} ${radius * 0.6} L${-radius * 0.2} ${radius * 0.3}`)}`,
  );
const bell = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="13" fill="#777" stroke="#fff" stroke-width="5"/>${line(`M${x - 6} ${y + 3} L${x + 6} ${y + 3}`, 3)}`;

/** A devil of a jester: on one leg on a large marble, with the others in the air. */
export const MARBLES_EMBLEM = `
  ${eyeball(70, 206, 29, 20)}${eyeball(108, 104, 32, 60)}${eyeball(196, 38, 34, 110)}${eyeball(316, 38, 34, 70)}${eyeball(404, 104, 32, 140)}${eyeball(442, 206, 29, 160)}
  ${part('M302 336 C352 348 396 336 404 304 L388 296 L420 266 L432 310 L418 306 C408 364 346 378 294 356Z')}
  <circle cx="256" cy="434" r="72" fill="#666" stroke="#fff" stroke-width="6.5"/>
  ${line('M188 446 C216 476 236 414 262 432 C286 448 304 424 324 412', 5)}${line('M196 470 C222 490 246 444 270 454 C290 460 306 450 320 440', 3)}
  ${shine('M206 404 C212 388 226 376 242 372 C234 384 220 388 214 406Z M282 452 C284 468 288 472 304 474 C288 476 284 480 282 496 C280 480 276 476 260 474 C276 472 280 468 282 452Z')}
  ${part('M268 316 C296 322 336 318 350 340 C354 362 330 378 304 384 L296 404 C312 410 312 420 298 422 L262 414 C258 398 266 376 284 366 L304 354 C288 356 270 350 256 342Z')}
  ${part('M224 318 C220 340 224 352 222 364 C200 366 188 356 180 344 C168 346 170 366 182 378 C202 390 236 388 246 372 L256 330Z')}
  ${part('M206 260 C186 290 190 330 222 344 C250 354 282 352 298 334 C318 312 316 284 304 260Z')}
  ${line('M256 270 L256 348 M206 306 L236 326 M306 306 L276 326', 3.5)}<circle cx="256" cy="292" r="6" fill="#fff"/><circle cx="256" cy="318" r="6" fill="#fff"/>
  ${mirrored(`${part('M214 268 C178 288 140 286 122 264 C112 268 98 262 98 250 C84 246 86 230 98 230 C98 216 116 214 122 224 C138 222 144 236 138 246 C154 260 182 256 208 240Z')}${line('M100 250 L114 248 M100 232 L114 238', 3.5)}`)}
  ${part('M170 262 L190 240 L206 258 L230 240 L256 262 L282 240 L306 258 L322 240 L342 262 C312 288 200 288 170 262Z', '#606060', 5)}
  ${part('M168 172 C166 128 204 104 256 104 C308 104 346 128 344 172 C342 222 304 256 256 256 C208 256 170 222 168 172Z')}
  ${mirrored(`${part('M256 118 C220 134 180 142 164 172 C132 164 118 138 128 104 C140 92 158 94 166 104 C184 74 224 66 256 92Z', '#5c5c5c')}${hatch('M142 116 L160 124 M140 130 L158 138 M146 146 L166 150 M190 96 L202 116 M206 88 L216 108 M222 84 L230 102')}`)}
  ${bell(126, 178)}${bell(386, 178)}
  ${mirrored(`${shine('M190 168 C208 158 236 172 244 192 C222 202 198 192 190 168Z')}${line('M184 152 C208 146 232 158 248 178', 6)}${line('M204 200 L200 214 M212 202 L210 212', 3)}`)}
  <circle cx="256" cy="202" r="11" fill="#fff"/>
  ${part('M186 206 C216 226 296 226 326 206 C322 236 296 250 256 250 C216 250 190 236 186 206Z', DARK, 5)}
  ${shine('M194 211 L206 232 L218 218Z M222 219 L234 236 L246 221Z M266 221 L278 236 L290 219Z M294 218 L306 232 L318 211Z M244 249 L256 230 L268 249Z')}`;
