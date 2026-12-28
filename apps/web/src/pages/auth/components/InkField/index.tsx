type TInkFieldProps = React.ComponentProps<'input'> & {
  /** What stands before it, in the short words of the original. */
  sign: 'ID' | 'PW';
  /** What it is for, in whole words. */
  name: string;
  label: string;
};

/** A line drawn by hand to write on. */
const InkField: React.FC<TInkFieldProps> = ({ sign, label, ...props }) => {
  return (
    <label className="relative flex items-end gap-2 text-[#4b2308] focus-within:text-[#b5400a] has-aria-invalid:text-[#a3280f]">
      <span aria-hidden className="w-8 text-lg leading-7 tracking-wider">
        {sign}
      </span>
      <input
        {...props}
        aria-label={label}
        placeholder={label}
        className="h-7 min-w-0 flex-1 bg-transparent px-1.5 font-sans text-base font-normal text-[#2a1204] outline-none placeholder:text-[#7a4a1e]/70 placeholder:italic autofill:transition-[background-color] autofill:duration-[99999s]"
      />
      <svg
        aria-hidden
        viewBox="0 0 224 8"
        preserveAspectRatio="none"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        filter="url(#pencil)"
        className="pointer-events-none absolute right-0 -bottom-1.5 left-10 h-2 w-[calc(100%-2.5rem)]"
      >
        <path d="M2 4c40-3 84 1 124-1 34-1 66 2 96 0M8 6c52-2 104 0 206-2" />
      </svg>
    </label>
  );
};

export default InkField;
