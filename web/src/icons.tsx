const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Icon = {
  overview: () => (
    <svg viewBox="0 0 24 24" {...s}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>
  ),
  servers: () => (
    <svg viewBox="0 0 24 24" {...s}><rect x="3" y="4" width="18" height="7" rx="2" /><rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 7.5h.01M7 16.5h.01" /></svg>
  ),
  tools: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" /></svg>
  ),
  groups: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /><path d="m3 17.5 9 5 9-5" opacity=".5" /></svg>
  ),
  tokens: () => (
    <svg viewBox="0 0 24 24" {...s}><circle cx="8" cy="15" r="4" /><path d="m10.8 12.2 8.2-8.2M16 7l3 3M14 9l2 2" /></svg>
  ),
  activity: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>
  ),
  connect: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M9 15 15 9" /><path d="M11 6.5 13 4.5a4.2 4.2 0 0 1 6 6L17 12.5" /><path d="M13 17.5 11 19.5a4.2 4.2 0 0 1-6-6L7 11.5" /></svg>
  ),
  search: () => (
    <svg viewBox="0 0 24 24" {...s}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
  ),
  plus: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M12 5v14M5 12h14" /></svg>
  ),
  refresh: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>
  ),
  trash: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
  ),
  play: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M7 4v16l13-8z" /></svg>
  ),
  copy: () => (
    <svg viewBox="0 0 24 24" {...s}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
  ),
  close: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M6 6l12 12M18 6 6 18" /></svg>
  ),
  sparkle: () => (
    <svg viewBox="0 0 24 24" {...s}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>
  ),
};

/** Hub mark: many servers (outer nodes) routed through one gateway (center). */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 12 5.5 5.5M12 12l6.5-6.5M12 12l-6.5 6.5M12 12l6.5 6.5" opacity=".75" />
      <rect x="8.6" y="8.6" width="6.8" height="6.8" rx="2" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="4.5" r="2" fill="currentColor" stroke="none" />
      <circle cx="19.5" cy="4.5" r="2" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="19.5" r="2" fill="currentColor" stroke="none" />
      <circle cx="19.5" cy="19.5" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}
