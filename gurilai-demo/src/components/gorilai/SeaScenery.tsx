"use client";

const ISLAND_TERRAIN = [
  "M12 119Q10 103 29 99Q43 89 66 98Q83 91 103 97Q132 94 147 111Q159 125 130 136Q102 146 77 136Q54 144 32 135Q12 134 12 119Z",
  "M12 125Q26 109 40 104Q52 89 74 97Q100 96 107 108Q134 105 145 117Q158 133 131 138L95 140Q82 134 67 139L36 141Q12 140 12 125Z",
  "M13 116Q22 102 39 104Q52 100 61 95Q75 88 93 98Q105 104 123 99Q147 95 148 116Q153 135 131 139Q116 143 100 134Q85 128 72 138Q46 148 29 135Q14 133 13 116Z",
  "M13 124Q8 111 27 106L49 104Q62 92 85 96Q104 90 112 102L134 107Q152 110 149 126Q145 140 121 141L94 136L70 142L38 138Q20 137 13 124Z",
  "M12 123Q11 107 38 102Q52 99 67 96Q96 88 109 101Q124 98 144 109Q157 119 141 134Q129 144 100 137Q78 150 56 136Q27 141 12 123Z",
  "M12 120Q15 107 37 105Q49 93 72 101Q85 91 105 96Q113 105 131 103Q148 102 150 118Q152 138 127 141Q106 137 89 141Q69 146 49 136Q23 142 12 120Z",
];

export function Island({
  variant,
  terrain = variant,
  showSign = true,
}: {
  variant: number;
  terrain?: number;
  showSign?: boolean;
}) {
  const land = ISLAND_TERRAIN[terrain % ISLAND_TERRAIN.length];
  return (
    <svg aria-hidden="true" className="island-art" viewBox="0 0 160 160">
      <ellipse cx="80" cy="124" rx="78" ry="29" fill="#39dfdb" opacity=".65" />
      <ellipse className="island-foam" cx="80" cy="123" rx="75" ry="25" fill="none" stroke="#caffff" strokeWidth="3" strokeDasharray="52 8 23 6" />
      <path d={land} fill="#d78a46" />
      <path d={land} transform="translate(0 -5)" fill="#ffdc8c" />
      <path d={land} transform="translate(80 108) scale(.86 .78) translate(-80 -114)" fill="#ffefb7" />
      <path fill="#168457" d="M23 109Q14 82 34 96Q31 68 51 91Q65 73 69 104L104 100Q119 68 124 94Q150 82 137 111Z" />
      <path fill="#86ce45" d="M25 109Q20 93 43 104Q40 85 57 103L106 106Q119 90 120 103Q141 91 136 111Z" />
      {variant === 4 && <circle cx="37" cy="37" r="24" fill="#ffb747" stroke="#ffe58a" strokeWidth="5" />}
      <g transform={["", "translate(4 22) scale(.8)", "translate(78 12) scale(-.8 .9)", "translate(0 34) scale(.68)", "translate(20 25) scale(.78)"][variant]}>
        <path d="M42 110Q57 81 39 42L45 39Q70 77 57 110Z" fill="#99502b" />
        <path d="M48 104Q60 77 42 43" stroke="#e7a259" strokeWidth="5" fill="none" strokeDasharray="8 3" />
        <path fill="#08785a" d="M42 42Q4 23 3 64Q20 46 42 45Q16 52 26 80Q32 58 45 46Q64 46 78 68Q80 33 42 42" />
        <path fill="#70cf43" d="M42 42Q31 8 6 24Q25 26 42 42Q44 7 73 12Q55 23 46 41Q72 18 89 43Q65 35 42 45Z" />
        <circle cx="39" cy="46" r="5" fill="#733921" />
        <circle cx="48" cy="45" r="5" fill="#ac632c" />
      </g>
      {variant === 1 && (
        <g>
          <path d="M46 99L51 46H66L71 99Z" fill="#fff8de" />
          <path d="M50 55H67L68 66H49ZM48 76H69L70 87H47ZM43 39L58 26L74 39Z" fill="#ed5746" />
          <path d="M49 39H68V49H49Z" fill="#ffdf64" stroke="#573d36" strokeWidth="3" />
        </g>
      )}
      {variant === 2 && [24, 42, 65, 132].map((x, i) => (
        <g key={x} transform={`translate(${x} ${86 - (i % 2) * 10})`}>
          <path d="M0 0C-18 -2 -8 -16 0 -7C8 -16 18 -2 0 0C9 12 -9 12 0 0" fill="#ff6394" />
          <circle cy="-2" r="3" fill="#ffe576" />
        </g>
      ))}
      {variant === 3 && (
        <g>
          <path d="M38 67H80V98H38Z" fill="#ffce80" />
          <path d="M27 71L58 42L89 71Z" fill="#db6335" stroke="#983d26" strokeWidth="3" />
          <path d="M53 98V78H65V98" fill="#764124" />
        </g>
      )}
      {showSign && (
        <>
          <rect x="82" y="79" width="11" height="28" rx="2" fill="#8d4b2b" />
          <circle cx="87.5" cy="62" r="22" fill="#fff9e6" stroke="var(--trim)" strokeWidth="4" />
        </>
      )}
      <path d="M38 127l5-4 5 4-5 3Z M111 128l4-3 4 3-4 2Z" fill="var(--trim)" />
    </svg>
  );
}

export function Sailboat() {
  return (
    <svg aria-hidden="true" className="sea-boat" viewBox="0 0 128 108">
      <path d="M7 95Q22 87 36 95T66 95T96 95T124 95" fill="none" stroke="#bafcff" strokeWidth="4" strokeLinecap="round" />
      <path d="M11 73H116L100 91H28Z" fill="#a5532a" stroke="#6b331e" strokeWidth="3" strokeLinejoin="round" />
      <path d="M19 80H109" stroke="#efae58" strokeWidth="3" strokeLinecap="round" />
      <path d="M62 15V75" stroke="#653e2c" strokeWidth="5" strokeLinecap="round" />
      <path d="M60 18Q44 48 24 68H60Z" fill="#fff5ce" stroke="#d6b574" strokeWidth="2" />
      <path d="M67 28Q91 47 103 67H67Z" fill="#ffb951" stroke="#d78b37" strokeWidth="2" />
      <path d="M64 13Q75 9 86 15L65 23Z" fill="#f35f54" />
    </svg>
  );
}

function Seagulls() {
  return (
    <div className="gull-sky" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} viewBox="0 0 100 44" style={{ animationDelay: `${1 + i * 0.65}s` }}>
          <g fill="#fffcf2">
            <path d="M51 26Q32 -5 1 9Q28 9 50 34Z" />
            <path d="M49 26Q68 -5 99 9Q72 9 50 34Z" />
            <path d="M34 35L48 25Q61 19 63 27L68 29Q54 30 51 34Z" />
          </g>
          <path fill="#ffb542" d="M62 26L71 29H62Z" />
        </svg>
      ))}
    </div>
  );
}

/**
 * Animated sea surf & flying seagulls scenery shared between the bottom wave dialog
 * and full-screen login / island selection backdrops.
 */
export function SeaScenery() {
  return (
    <>
      <div className="surf" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <div
            key={i}
            style={{
              top: `${i * 6.6 - 2}%`,
              animationDuration: `${7 + (i % 6)}s`,
              animationDelay: `${-i * 2.73}s`,
              animationDirection: i % 2 ? "reverse" : "normal",
              opacity: 0.22 + (i % 4) * 0.08,
            }}
          />
        ))}
      </div>
      <Seagulls />
    </>
  );
}
