import { getUiUrl } from '@/constants/ui-art';

type TGuildBarProps = {
  art: 'guild-bar-slot' | 'guild-bar-info' | 'guild-bar-ranking';
  name: string;
  /** With the size of the picture. */
  style: React.CSSProperties;
};

/** The orange line with the name of a guild. "Guild" is part of the picture. */
const GuildBar: React.FC<TGuildBarProps> = ({ art, name, style }) => (
  <span
    className="truncate pl-12 text-sm/5"
    style={{ ...style, backgroundImage: `url(${getUiUrl(art)})` }}
  >
    <span className="sr-only">Guild </span>[{name}]
  </span>
);

export default GuildBar;
