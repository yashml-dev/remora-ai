export function FigmaIcon({ name, size = 18 }) {
  const paths = {
    camera: (
      <>
        <path d="M14.5 6 13 4H7L5.5 6H3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2z" />
        <circle cx="10" cy="12" r="3.2" />
      </>
    ),
    users: (
      <>
        <path d="M14 17v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 2 15.5V17" />
        <circle cx="8" cy="6.5" r="3" />
        <path d="M14 4.5a3 3 0 0 1 0 5.8M18 17v-1.5a3.5 3.5 0 0 0-2.3-3.3" />
      </>
    ),
    memory: (
      <>
        <path d="M6 2h8a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" />
        <path d="M7 7h6M7 11h4M7 15h5" />
      </>
    ),
    activity: <path d="M2 10h3l2-5 4 10 2-5h5" />,
    ingest: (
      <>
        <path d="M10 3v10M6 9l4 4 4-4" />
        <path d="M3 14v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" />
      </>
    ),
    mic: (
      <>
        <rect x="7" y="2" width="6" height="10" rx="3" />
        <path d="M4 9a6 6 0 0 0 12 0M10 15v3M7 18h6" />
      </>
    ),
    stop: <rect x="5" y="5" width="10" height="10" rx="1" />,
    chevron: <path d="m6 8 4 4 4-4" />,
    expand: <path d="M7 3H3v4M13 3h4v4M7 17H3v-4M13 17h4v-4" />,
    check: <path d="m4 10 4 4 8-8" />,
    close: <path d="m5 5 10 10M15 5 5 15" />,
    search: (
      <>
        <circle cx="9" cy="9" r="6" />
        <path d="m13.5 13.5 4 4" />
      </>
    ),
    plus: <path d="M10 3v14M3 10h14" />,
    shield: (
      <>
        <path d="M10 2 4 4.5v5c0 3.8 2.5 6.7 6 8.5 3.5-1.8 6-4.7 6-8.5v-5L10 2Z" />
        <path d="m7.5 10 1.7 1.7 3.5-3.5" />
      </>
    ),
    arrow: <path d="M4 10h12m-4-4 4 4-4 4" />,
    upload: (
      <>
        <path d="M10 13V3M6 7l4-4 4 4" />
        <path d="M3 14v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" />
      </>
    ),
    dots: (
      <>
        <circle cx="4" cy="10" r="1" fill="currentColor" />
        <circle cx="10" cy="10" r="1" fill="currentColor" />
        <circle cx="16" cy="10" r="1" fill="currentColor" />
      </>
    ),
  };

  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
