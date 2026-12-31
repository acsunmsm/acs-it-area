import Image from 'next/image';
import ui from './portal.module.css';

function Spark({ x, y, size }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M0 -16Q1 -1 14 0Q1 1 0 16Q-1 1 -14 0Q-1 -1 0 -16"
    />
  );
}

export default function PortalArt({ access = false }) {
  return (
    <div className={ui.art} aria-hidden="true">
      <svg viewBox="0 0 520 440" fill="none">
        <circle cx="270" cy="217" r="184" fill="#ffffff" opacity=".065" />
        <g stroke="#b7b1ff" opacity=".52">
          <ellipse cx="260" cy="218" rx="262" ry="111" transform="rotate(-31 260 218)" />
          <ellipse cx="260" cy="218" rx="257" ry="123" transform="rotate(25 260 218)" />
          <circle cx="270" cy="217" r="202" strokeDasharray="3 8" />
        </g>
        <g fill="#6fedee">
          <circle cx="44" cy="160" r="10" />
          <circle cx="440" cy="302" r="16" />
          <Spark x="228" y="60" size="1.3" />
          <Spark x="366" y="370" size=".85" />
        </g>
        <g fill="#ffca00">
          <circle cx="452" cy="83" r="17" />
          <circle cx="116" cy="355" r="8" />
          <Spark x="80" y="213" size="1.2" />
        </g>
        <g fill="white">
          <Spark x="478" y="237" size=".9" />
          <Spark x="318" y="402" size=".6" />
          <Spark x="141" y="108" size=".7" />
        </g>
        <g transform="translate(195 102) rotate(10 120 85)">
          <rect x="4" y="12" width="245" height="176" rx="13" fill="#21119b" opacity=".4" />
          <rect y="6" width="245" height="176" rx="13" fill="#bcb6ff" />
          <rect width="245" height="176" rx="13" fill="white" />
          <rect x="10" y="10" width="225" height="156" rx="7" stroke="#aba3fc" strokeWidth="2" />
          {access ? (
            <>
              <rect x="91" y="17" width="62" height="9" rx="4.5" fill="#3824dc" />
              <path
                d="M109 -120V10Q109 18 119 18H128Q136 18 136 10V-120"
                stroke="#6fedee"
                strokeWidth="13"
                transform="rotate(8 124 18)"
              />
              <circle cx="68" cy="87" r="39" fill="#dedaff" />
              <circle cx="68" cy="76" r="14" fill="#412bfd" />
              <path d="M42 115C45 84 91 84 94 115Q68 137 42 115" fill="#412bfd" />
              <path d="M125 67H201" stroke="#412bfd" strokeWidth="10" strokeLinecap="round" />
              <path d="M125 90H186M125 108H211" stroke="#aba3fc" strokeWidth="6" strokeLinecap="round" />
            </>
          ) : (
            <>
              <g transform="translate(122 41)" stroke="#412bfd" strokeWidth="2">
                {[0, 60, 120].map((angle) => (
                  <ellipse key={angle} rx="19" ry="7" transform={`rotate(${angle})`} />
                ))}
                <circle r="3" fill="#412bfd" />
              </g>
              <path d="M69 76H176" stroke="#412bfd" strokeWidth="9" strokeLinecap="round" />
              <path d="M47 98H198M67 112H178" stroke="#c3befb" strokeWidth="5" strokeLinecap="round" />
              <path d="M58 143q34 -43 16 0q-8 14 19 -10q-2 12 20 4" stroke="#251f20" strokeWidth="2" />
            </>
          )}
          <g transform="translate(202 149)">
            {!access && <path d="M-25 14L-32 64L-9 50L9 65L23 12" fill="#ff4601" />}
            <circle r="36" fill="#ffca00" />
            <circle r="28" stroke="#fff4aa" strokeWidth="2" />
            <path
              d="M-14 1L-4 11L15 -10"
              stroke="#251f20"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </svg>
      <Image src="/assets/img/otto-explica.png" alt="" width={500} height={500} priority />
    </div>
  );
}
