import { Tooltip } from 'antd';

type TEffectTipProps = { name: string; lines: string[]; children: React.ReactElement };

/** Tells what a buff or debuff does while the mouse is over it. */
const EffectTip: React.FC<TEffectTipProps> = ({ name, lines, children }) => (
  <Tooltip
    title={
      <>
        <b>{name}</b>
        {lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </>
    }
  >
    {children}
  </Tooltip>
);

export default EffectTip;
