const PATHS = {
  talk: 'M4 4h16v12H11l-5 4v-4H4z',
  lock: 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  add: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0zM19 7v7M15.5 10.5h7',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.2v.6',
  yes: 'M4 12.5l5.5 5.5L20 6.5',
  no: 'M6 6l12 12M18 6L6 18',
  up: 'M12 20V5M5.5 11.5L12 5l6.5 6.5',
  down: 'M12 4v15M5.5 12.5L12 19l6.5-6.5',
  mood: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 16.5c2-2.5 6-2.5 8 0M7.5 8.5l2.5 1.5M16.5 8.5L14 10',
  crown: 'M4 18h16M4.5 14.5L3.5 6l5 4L12 4l3.5 6 5-4-1 8.5z',
} as const;
export type TIconName = keyof typeof PATHS;

/** As large as the letters around it, in their colour. Decoration only. */
const Icon: React.FC<{ name: TIconName }> = ({ name }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width="1.15em"
    height="1.15em"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0"
  >
    <path d={PATHS[name]} />
  </svg>
);

export default Icon;
