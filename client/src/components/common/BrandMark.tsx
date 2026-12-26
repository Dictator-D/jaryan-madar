export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Jaryan Madar"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="9" fill="#1A1D24" stroke="#262A35" strokeWidth="1" />
      <path
        d="M8.5 16H13.5C15.1 16 16.5 14.6 16.5 13V10.5C16.5 9.67 17.17 9 18 9H22"
        stroke="#E85D3F"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M16.5 14.5V21C16.5 22.1 17.4 23 18.5 23H22"
        stroke="#F3F4F6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="8.5" cy="16" r="2.2" fill="#E85D3F" />
      <circle cx="22.5" cy="9" r="2.2" fill="#F3F4F6" />
      <circle cx="22.5" cy="23" r="2.2" fill="#2FB380" />
    </svg>
  );
}
