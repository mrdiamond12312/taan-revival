import { useId } from 'react';

/** What a gunner drew on the sheet, around the words: a shot from one side to the other. */
const Scribbles: React.FC = () => {
  const id = useId();
  return (
    <svg
      aria-hidden
      viewBox="0 66 344 264"
      fill="none"
      stroke="#4b2308"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      filter="url(#pencil)"
      className="pointer-events-none absolute inset-0 -z-1"
    >
      <g id={id}>
        {/* Around the button, twice in one go. */}
        <path
          d="M118 247c-22-6-19-23 10-29 38-8 91-6 108 7 16 14-13 26-57 27-41 1-81-5-79-20 2-12 38-19 74-19 35 0 72 6 71 19-1 9-17 14-34 17"
          stroke="#a3280f"
        />
        {/* The ground, the cannon with its shade, and the smoke of the shot. */}
        <path d="M21 271c9-3 17 1 27-1 13-3 24 1 35-4M27 276c12-3 21 1 33-2M46 279l19-2" />
        <path d="M35 262c-1-6 4-10 9-9 6 1 8 7 5 11-4 5-13 4-14-2ZM42 254l1 14M35 261l14 1M37 256l11 10" />
        <path d="M37 251c5-6 11-12 17-17l8 8c-4 6-10 11-15 15" />
        <path d="m44 249 7 6M48 245l7 6M52 241l6 6M55 237l5 5M52 233l11 11" strokeWidth="1" />
        <path d="M65 233c-3-4 1-8 5-6 0-5 7-6 8-1 5-1 7 5 2 7 1 4-5 6-8 3-3 2-7 1-7-3Z" />
        <path d="M84 218l5-4M94 211l6-3" />
        {/* What it is aimed at. */}
        <path d="M252 209l6 4M263 217l5 5M272 227l4 6M279 237l3 5M276 237l7 6 1-9" />
        <path d="M250 271c13-4 24 1 39-2 12-2 20 1 31-1M258 276c16-2 28 0 45-2" />
        <path
          d="M279 249c5 5 11 9 17 15M280 251l15 14M297 247c-5 6-11 11-18 17M298 249l-17 17"
          stroke="#a3280f"
        />
        <path
          d="M276 263c-6-9 1-20 13-20 12-1 19 9 15 18-4 10-19 13-27 5-5-5-5-13 1-18"
          stroke="#a3280f"
        />
        {/* Hits so far, five to a bundle. */}
        <path d="M288 207c1 5 0 10 1 15M294 205c-1 6 1 11 0 17M299 207l2 15M306 204c0 6-1 12 0 17M283 220c9-4 18-7 27-12M317 206c-1 5 1 10 0 16" />
      </g>
      {/* Nobody draws a line only once. */}
      <use href={`#${id}`} transform="translate(1.2 -.8) rotate(.35)" opacity="0.45" />
    </svg>
  );
};

export default Scribbles;
