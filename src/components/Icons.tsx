import React from "react";

interface IconProps {
  className?: string;
}

export const IconTactileMark: React.FC<IconProps> = ({ className = "w-5 h-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="5.5" fill="#0B0B0C" stroke="#2C2C36" strokeWidth="1.2" />
    <rect x="4.6" y="4.8" width="4" height="4" rx="1.2" fill="currentColor" />
    <rect x="10" y="4.8" width="4" height="4" rx="1.2" fill="currentColor" />
    <rect x="15.4" y="4.8" width="4" height="4" rx="1.2" fill="#E61919" />
    <rect x="4.6" y="10" width="4" height="4" rx="1.2" fill="#1D1D25" />
    <rect x="10" y="10" width="4" height="4" rx="1.2" fill="currentColor" />
    <rect x="15.4" y="10" width="4" height="4" rx="1.2" fill="#1D1D25" />
    <rect x="4.6" y="15.2" width="4" height="4" rx="1.2" fill="#1D1D25" />
    <rect x="10" y="15.2" width="4" height="4" rx="1.2" fill="currentColor" />
    <rect x="15.4" y="15.2" width="4" height="4" rx="1.2" fill="#1D1D25" />
  </svg>
);

export const IconOnboardChip: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="5" width="10" height="10" stroke="currentColor" strokeWidth="1.35" />
    <rect x="8" y="8" width="4" height="4" fill="currentColor" />
    <path
      d="M7.5 2V5M12.5 2V5M7.5 15V18M12.5 15V18M2 7.5H5M2 12.5H5M15 7.5H18M15 12.5H18"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="square"
    />
  </svg>
);

export const IconLed: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.35" />
    <path
      d="M10 2V4.2M10 15.8V18M2 10H4.2M15.8 10H18M4.3 4.3L5.9 5.9M14.1 14.1L15.7 15.7M15.7 4.3L14.1 5.9M5.9 14.1L4.3 15.7"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="square"
    />
  </svg>
);

export const IconRefresh: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M16.2 10A6.2 6.2 0 1 1 14.3 5.5L16.5 7.5M16.5 3.5V7.5H12.5"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="square"
    />
  </svg>
);

export const IconLock: React.FC<IconProps> = ({ className = "w-3.5 h-3.5" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="9" width="12" height="8.5" stroke="currentColor" strokeWidth="1.4" />
    <path d="M7 9V6.5A3 3 0 0 1 13 6.5V9" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const IconBan: React.FC<IconProps> = ({ className = "w-3.5 h-3.5" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="6.75" stroke="currentColor" strokeWidth="1.4" />
    <path d="M5.2 14.8L14.8 5.2" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const IconArrowLeft: React.FC<IconProps> = ({ className = "w-3.5 h-3.5" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M16 10H4M9 5L4 10L9 15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
  </svg>
);

export const IconCrosshair: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="5.5" stroke="currentColor" strokeWidth="1.35" />
    <path d="M10 2V5M10 15V18M2 10H5M15 10H18" stroke="currentColor" strokeWidth="1.35" strokeLinecap="square" />
  </svg>
);

export const IconWaveform: React.FC<IconProps> = ({ className = "w-4 h-4" }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M2.5 10V10M5.5 7V13M8.5 4V16M11.5 6V14M14.5 3V17M17.5 8V12"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
    />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ className = "w-3.5 h-3.5" }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
  </svg>
);

export const IconWinMinimize: React.FC<IconProps> = ({ className = "w-3 h-3" }) => (
  <svg viewBox="0 0 12 12" fill="none" className={className} aria-hidden="true">
    <path d="M2 6H10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="square" />
  </svg>
);

export const IconWinMaximize: React.FC<IconProps> = ({ className = "w-3 h-3" }) => (
  <svg viewBox="0 0 12 12" fill="none" className={className} aria-hidden="true">
    <rect x="2" y="2" width="8" height="8" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const IconWinClose: React.FC<IconProps> = ({ className = "w-3 h-3" }) => (
  <svg viewBox="0 0 12 12" fill="none" className={className} aria-hidden="true">
    <path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="square" />
  </svg>
);
