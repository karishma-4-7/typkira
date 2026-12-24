import React from 'react';
import { CarModel } from '../types/game';

interface RaceCarSpriteProps {
  car: CarModel;
  speedRatio: number; // 0 to 1.5
  nitroActive: boolean;
  isStalled?: boolean;
}

export const RaceCarSprite: React.FC<RaceCarSpriteProps> = ({
  car,
  speedRatio,
  nitroActive,
  isStalled = false,
}) => {
  // Wheel rotation speed via CSS animation duration
  const wheelDuration = speedRatio > 0.05 ? `${Math.max(0.11, 0.55 - speedRatio * 0.35)}s` : '0s';
  const isMoving = speedRatio > 0.04;

  return (
    <div
      className={`relative select-none transition-transform duration-150 ${
        isStalled ? 'animate-shake-x' : ''
      }`}
      style={{
        width: '108px',
        height: '42px',
        transform: nitroActive ? 'translateY(-1px) scale(1.03)' : 'translateY(0) scale(1)',
      }}
    >
      {/* Nitro Exhaust Flames */}
      {(nitroActive || speedRatio > 0.65) && (
        <div
          className="absolute -left-8 top-[17px] pointer-events-none flex items-center"
          style={{ opacity: nitroActive ? 1 : 0.6 }}
        >
          <svg
            width={nitroActive ? '38' : '22'}
            height="16"
            viewBox="0 0 38 16"
            className="animate-flame"
          >
            <defs>
              <linearGradient id={`flame-${car.id}`} x1="100%" y1="50%" x2="0%" y2="50%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="30%" stopColor={nitroActive ? '#38BDF8' : '#FBBF24'} />
                <stop offset="70%" stopColor={nitroActive ? '#2563EB' : '#F97316'} />
                <stop offset="100%" stopColor="transparent" />
              </linearGradient>
            </defs>
            <path
              d="M38 4 C26 1, 14 5, 0 8 C14 11, 26 15, 38 12 Z"
              fill={`url(#flame-${car.id})`}
            />
          </svg>
        </div>
      )}

      {/* Subtle Ground Shadow */}
      <div className="absolute bottom-[2px] left-2 right-2 h-[6px] rounded-full bg-black/65 blur-[2px]" />

      {/* Headlight Beam */}
      {isMoving && (
        <div
          className="absolute -right-12 top-[13px] w-14 h-5 pointer-events-none"
          style={{
            background: 'linear-gradient(90deg, rgba(254,249,195,0.34) 0%, rgba(254,249,195,0) 100%)',
            clipPath: 'polygon(0 35%, 100% 0, 100% 100%, 0 65%)',
          }}
        />
      )}

      {/* Main Vector Car Body */}
      <svg
        viewBox="0 0 120 46"
        className="w-full h-full overflow-visible"
        aria-label={car.name}
      >
        {/* Rear Wing / Spoiler */}
        {car.svgType === 'lmp' ? (
          <path d="M8 10 L16 10 L18 22 L10 22 Z" fill="#0F172A" stroke={car.accentHex} strokeWidth="1" />
        ) : (
          <path d="M5 13 L17 11 L18 15 L12 20 L8 20 Z" fill="#0F172A" stroke={car.accentHex} strokeWidth="0.9" />
        )}

        {/* Chassis Body */}
        {car.svgType === 'hyper' ? (
          <path
            d="M11 29 L13 20 L27 17 L44 10 C55 8, 69 9, 80 15 L103 19 C111 21, 116 24, 116 29 L112 32 L11 32 Z"
            fill={car.colorHex}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1"
          />
        ) : car.svgType === 'lmp' ? (
          <path
            d="M10 30 L12 18 L34 17 L47 10 C57 9, 68 10, 77 16 L104 19 C112 21, 116 25, 116 30 L110 32 L10 32 Z"
            fill={car.colorHex}
            stroke="rgba(255,255,255,0.24)"
            strokeWidth="1"
          />
        ) : (
          <path
            d="M11 29 L14 19 L29 17 L43 10 C56 9, 71 10, 82 16 L102 19 C110 21, 115 24, 115 29 L111 32 L11 32 Z"
            fill={car.colorHex}
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="1"
          />
        )}

        {/* Racing Livery Stripe */}
        <path
          d="M16 24 L98 24 L106 26 L14 26 Z"
          fill={car.accentHex}
          opacity="0.92"
        />

        {/* Carbon Splitter & Side Skirt */}
        <path d="M12 30 L114 30 L116 33 L10 33 Z" fill="#090D14" />

        {/* Cockpit Canopy Glass */}
        <path
          d="M42 17 L49 11.5 C57 10.5, 67 11, 75 16.5 L77 18.5 L42 18.5 Z"
          fill="#0F172A"
          stroke="rgba(148,163,184,0.45)"
          strokeWidth="0.9"
        />
        <path d="M51 12.5 L62 12.5 L68 16.5 L47 16.5 Z" fill="rgba(226,232,240,0.2)" />

        {/* Side Intake Vent */}
        <path d="M48 21 L63 21 L60 27 L46 27 Z" fill="#090D14" opacity="0.78" />

        {/* Headlight */}
        <path d="M104 20.5 L112 22 L111 24.5 L103 23.5 Z" fill="#FEF9C3" />

        {/* Taillight */}
        <rect
          x="10.5"
          y="20.5"
          width="3.5"
          height="4.5"
          rx="1"
          fill={isStalled ? '#FF2E2E' : '#EF4444'}
        />

        {/* Rear Wheel */}
        <g transform="translate(30, 32)">
          <circle r="9.5" fill="#090D14" stroke="#334155" strokeWidth="1.4" />
          <g
            style={{
              animation: isMoving ? `wheel-spin ${wheelDuration} linear infinite` : 'none',
            }}
          >
            <circle r="5.8" fill="#1E293B" stroke={car.accentHex} strokeWidth="1" />
            <line x1="-5" y1="0" x2="5" y2="0" stroke="#94A3B8" strokeWidth="1.3" />
            <line x1="0" y1="-5" x2="0" y2="5" stroke="#94A3B8" strokeWidth="1.3" />
            <circle r="1.8" fill={car.accentHex} />
          </g>
        </g>

        {/* Front Wheel */}
        <g transform="translate(93, 32)">
          <circle r="9.5" fill="#090D14" stroke="#334155" strokeWidth="1.4" />
          <g
            style={{
              animation: isMoving ? `wheel-spin ${wheelDuration} linear infinite` : 'none',
            }}
          >
            <circle r="5.8" fill="#1E293B" stroke={car.accentHex} strokeWidth="1" />
            <line x1="-5" y1="0" x2="5" y2="0" stroke="#94A3B8" strokeWidth="1.3" />
            <line x1="0" y1="-5" x2="0" y2="5" stroke="#94A3B8" strokeWidth="1.3" />
            <circle r="1.8" fill={car.accentHex} />
          </g>
        </g>
      </svg>
    </div>
  );
};
