import { useId } from "react";

// inline SVG flags: emoji flags don't render on Windows, these look the same everywhere.
// 3:2 box; the CSS (.flag) sets the size.

export function FlagGB() {
  const id = useId();
  return (
    <svg className="flag" viewBox="0 0 60 40" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <clipPath id={`${id}t`}>
        <path d="M30,20 h30 v20 z v20 h-30 z h-30 v-20 z v-20 h30 z" />
      </clipPath>
      <rect width="60" height="40" fill="#012169" />
      <path d="M0,0 L60,40 M60,0 L0,40" stroke="#fff" strokeWidth="8" />
      <path d="M0,0 L60,40 M60,0 L0,40" stroke="#C8102E" strokeWidth="4" clipPath={`url(#${id}t)`} />
      <path d="M30,0 v40 M0,20 h60" stroke="#fff" strokeWidth="12" />
      <path d="M30,0 v40 M0,20 h60" stroke="#C8102E" strokeWidth="7" />
    </svg>
  );
}

export function FlagES() {
  return (
    <svg className="flag" viewBox="0 0 60 40" aria-hidden="true">
      <rect width="60" height="40" fill="#AA151B" />
      <rect y="10" width="60" height="20" fill="#F1BF00" />
    </svg>
  );
}
