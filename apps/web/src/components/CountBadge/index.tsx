/** How many are waiting, on the corner of a button. Nothing when nobody is. */
const CountBadge: React.FC<{ count: number }> = ({ count }) =>
  count > 0 && (
    <b className="pointer-events-none absolute -top-1 -right-1 min-w-5 rounded-full bg-red-600 px-1 text-center font-readable text-xs leading-5 text-white shadow">
      {count}
    </b>
  );

export default CountBadge;
