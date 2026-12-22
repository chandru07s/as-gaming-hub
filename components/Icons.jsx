// Small line icons (inline SVG, no extra libraries).
const base = {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};

export const Gamepad = ({ size = 20, ...p }) => (
  <svg {...base} width={size} height={size} {...p}>
    <path d="M6.5 8h11a4.5 4.5 0 0 1 4.4 3.6l.9 4.6a2.6 2.6 0 0 1-4.5 2.2L16.5 16h-9l-1.8 2.4a2.6 2.6 0 0 1-4.5-2.2l.9-4.6A4.5 4.5 0 0 1 6.5 8Z" />
    <path d="M8 10.5v3M6.5 12h3" />
    <circle cx="15.5" cy="11" r=".7" fill="currentColor" />
    <circle cx="17.5" cy="13" r=".7" fill="currentColor" />
  </svg>
);
export const Bolt = ({ size = 18, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>
);
export const Shield = ({ size = 18, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const Clock = ({ size = 18, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const Users = ({ size = 18, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.4c1.8.8 3 2.6 3 4.6" /></svg>
);
