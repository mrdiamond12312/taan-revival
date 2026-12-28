import { DIGITS, getUiUrl, type TDigitArt } from '@/constants/ui-art';

/** Some pictures have a dot, a slash or a plus after the 9, and a minus after the plus. */
const toCell = (character: string) =>
  /\d/.test(character) ? Number(character) : character === '-' ? 11 : 10;

type TDigitsProps = { art: TDigitArt; value: number | string };

/** A number, 0 or more, in one of the original's number pictures. */
const Digits: React.FC<TDigitsProps> = ({ art, value }) => {
  const [cellWidth, height, widths] = DIGITS[art];
  const text = String(value);
  return (
    <span className="inline-flex">
      <span className="sr-only">{text}</span>
      {Array.from(text, (character, index) => {
        const cell = toCell(character);
        const width = widths[cell] ?? cellWidth;
        return (
          <span
            key={index}
            aria-hidden
            style={{
              width,
              height,
              backgroundImage: `url(${getUiUrl(`digits-${art}`)})`,
              backgroundPositionX: -cell * cellWidth - Math.floor((cellWidth - width) / 2),
            }}
          />
        );
      })}
    </span>
  );
};

export default Digits;
