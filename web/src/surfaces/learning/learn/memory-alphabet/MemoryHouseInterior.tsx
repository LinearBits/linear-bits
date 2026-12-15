import { MEMORY_HOUSE_ROOMS, type MemoryHouseRoomId } from './memoryHouseModel';

function RoomFurniture({ room, accent }: { room: MemoryHouseRoomId; accent: string }) {
  if (room === 'kitchen')
    return (
      <g data-house-furniture="kitchen">
        <path d="M164 112h51v56h-51Z" fill={accent} stroke="#54726f" strokeWidth="1.4" />
        <path d="M160 109h58v7h-58Z" fill="#fff3d6" />
        <path d="M181 119v42m18-42v42" stroke="#d2e2d2" strokeWidth="1" />
        <path d="M168 133h8m12 0h6m12 0h5" stroke="#f2d9a5" strokeWidth="2" />
        <ellipse cx="182" cy="109" rx="12" ry="4" fill="#9fb1a4" />
        <path d="M182 108v-9q6-8 9 0" fill="none" stroke="#718990" strokeWidth="3" />
        <rect
          x="40"
          y="94"
          width="29"
          height="70"
          rx="3"
          fill="#f1ecd8"
          stroke="#91a69e"
          strokeWidth="1.5"
        />
        <path d="M41 119h27m-5-13v7m0 17v11" stroke="#9aa89a" strokeWidth="2" />
        <path d="M164 83h49v17h-49Z" fill="#c4d5bd" />
        <path d="M177 85v13m15-13v13m13-13v13" stroke="#94ae9e" />
      </g>
    );
  if (room === 'lounge')
    return (
      <g data-house-furniture="lounge">
        <path d="M170 116h38v48h-38Z" fill="#ddd1b7" stroke="#9b8b78" strokeWidth="2" />
        <path d="M165 112h48v8h-48Z" fill="#bca58a" />
        <path d="M178 160v-25a10 10 0 0 1 20 0v25Z" fill="#67575b" />
        <path d="m185 156-3-7 7-10-1 8 6 3-1 8Z" fill="#efbf72" />
        <path
          d="M42 135q0-10 12-10h22q11 0 11 10v25H42Z"
          fill={accent}
          stroke="#896b70"
          strokeWidth="1.5"
        />
        <path d="M42 147h45m-38 15v6m31-6v6" stroke="#705e5b" strokeWidth="2" />
        <path d="M51 130v13m26-13v13" stroke="#d7b2a3" strokeWidth="2" />
        <path
          d="M153 120V90m-10 0 10-18 11 18Z"
          fill="#efdfb8"
          stroke="#9b917a"
          strokeWidth="1.6"
        />
      </g>
    );
  if (room === 'study')
    return (
      <g data-house-furniture="study">
        <path d="M39 75h36v86H39Z" fill="#99886f" stroke="#697b7c" strokeWidth="1.4" />
        <path d="M41 100h32m-32 26h32m-32 24h32" stroke="#665f54" strokeWidth="3" />
        {[0, 1, 2].map((row) => (
          <g key={row} transform={`translate(43 ${79 + row * 25})`}>
            <path
              d="M0 0h5v19H0Zm8 2h5v17H8Zm9-1h5v18h-5Zm7 0h4v18h-4Z"
              fill={row === 1 ? '#e7bd7c' : accent}
            />
            <path d="M1 14h3m5 0h3m6-1h3" stroke="#f2e3ba" />
          </g>
        ))}
        <path
          d="M158 133h56v7h-56Zm5 7v26m45-26v26"
          fill="#b38f66"
          stroke="#7f796c"
          strokeWidth="2"
        />
        <path
          d="M178 132v-24m-11 0 11-15 11 15Z"
          fill="#cfb26e"
          stroke="#747a72"
          strokeWidth="1.5"
        />
        <path d="M193 127h14v5h-14Z" fill="#edf0d7" />
      </g>
    );
  if (room === 'bedroom')
    return (
      <g data-house-furniture="bedroom">
        <path d="M149 119h60v40h-60Z" fill={accent} stroke="#827790" strokeWidth="2" />
        <path d="m148 144 63 0 10 28h-83Z" fill="#d8cae5" stroke="#988b9f" strokeWidth="1.5" />
        <path d="M141 170h78v8h-78Z" fill="#8f7f91" />
        <path d="M149 178v5m62-5v5" stroke="#776773" strokeWidth="3" />
        <rect x="156" y="135" width="22" height="11" rx="4" fill="#fff2e1" />
        <rect x="182" y="135" width="22" height="11" rx="4" fill="#fff2e1" />
        <path d="M40 88h33v75H40Z" fill="#b29fae" stroke="#887d8e" strokeWidth="1.5" />
        <path d="M56 90v71m-4-38v8m8-8v8" stroke="#e6d8d4" strokeWidth="1.3" />
        <path
          d="M84 132v29m-10-29 10-16 10 16Z"
          fill="#e2c590"
          stroke="#978b90"
          strokeWidth="1.4"
        />
      </g>
    );
  if (room === 'attic')
    return (
      <g data-house-furniture="attic">
        <path
          d="m36 25 89 73 99-76M125 24v74M37 26v130m186-133v132"
          stroke="#8f735b"
          strokeWidth="7"
          fill="none"
        />
        <path d="m39 27 86 67 96-70" stroke="#c5a277" strokeWidth="2" fill="none" />
        <path d="M169 136q22-21 43 0v28h-43Z" fill="#a2805c" stroke="#776a59" strokeWidth="1.5" />
        <path d="M169 142h43m-32-14v35m20-35v35" stroke="#dab275" strokeWidth="2" />
        <rect x="186" y="139" width="8" height="9" rx="1" fill="#edce90" />
        <path
          d="M44 132h21v32H44Zm4-22h15v21H48Z"
          fill="#c9aa7c"
          stroke="#9b825d"
          strokeWidth="1.4"
        />
        <path d="m46 137 17 20m-17 0 17-20" stroke="#a48a64" />
      </g>
    );
  return (
    <g data-house-furniture="hall">
      <path d="M44 135h31v29H44Z" fill={accent} stroke="#697f74" strokeWidth="1.5" />
      <path d="M40 132h39v5H40Z" fill="#e5cfaa" />
      <path d="M60 140v21m-8-10h4m8 0h4" stroke="#d7d6b5" />
      <path
        d="M173 116h37m-30 0v7m12-7v7m10-7v7"
        stroke="#997a60"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="m186 128-6 5-4 28h26l-5-28-6-5Z" fill={accent} stroke="#648375" strokeWidth="1.3" />
      <ellipse cx="58" cy="110" rx="11" ry="17" fill="#d5e3dc" stroke="#c2a77c" strokeWidth="3" />
      <path d="m51 113 10-12" stroke="#fff7df" strokeWidth="2" />
      <path d="M207 142v21m-7-21 7-12 7 12Z" fill="#bbaa86" stroke="#7c8877" strokeWidth="1.5" />
    </g>
  );
}

export function MemoryHouseInterior({
  roomIndex,
  id,
  compact = false,
}: {
  roomIndex: number;
  id: string;
  compact?: boolean;
}) {
  const room = MEMORY_HOUSE_ROOMS[roomIndex]!;
  return (
    <g className="peg-art__scene" data-house-room={room.id} data-scene-place={room.id}>
      <defs>
        <linearGradient id={`${id}-room-floor`} x2=".15" y2="1">
          <stop stopColor="#fff5d4" stopOpacity=".12" />
          <stop offset="1" stopColor="#453c42" stopOpacity=".24" />
        </linearGradient>
        <linearGradient id={`${id}-room-beam`} x2=".7" y2="1">
          <stop stopColor="#fff8d5" stopOpacity=".7" />
          <stop offset="1" stopColor="#fff8d5" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 0h240v240H0Z" fill={room.wall} />
      <path d="M0 0 39 25v137L0 211Z" fill={room.side} />
      <path d="m240 0-19 25v137l19 49Z" fill={room.accent} opacity=".6" />
      <path d="M0 0h240l-19 25H39Z" fill="#fff6de" opacity=".65" />
      <path d="m0 211 39-49h182l19 49v29H0Z" fill={room.floorColor} />
      <path d="m0 211 39-49h182l19 49v29H0Z" fill={`url(#${id}-room-floor)`} />
      <path
        d="M39 25v137h182V25M0 211l39-49m182 0 19 49"
        stroke="#f4ecd6"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M23 182h207M9 207h229M0 232h240m-207 8 64-78m5 78 24-78m51 78-21-78m70 78-42-78"
        stroke="#786f64"
        strokeWidth=".8"
        opacity=".4"
        fill="none"
      />
      <g data-scene-depth="window">
        <path d="M93 105V57a28 28 0 0 1 56 0v48Z" fill="#aeced2" stroke="#fff0ce" strokeWidth="3" />
        <path d="M96 93q22-22 50-3v14H96Z" fill="#9fbe9c" />
        <circle cx="133" cy="54" r="10" fill="#fff0b4" />
        <path d="M121 30v74m-26-32h52" stroke="#fff0ce" strokeWidth="2" />
        <path d="M88 106h66v5H88Z" fill="#c6ac88" />
        <path d="m97 74 115 151-69 9-41-142Z" fill={`url(#${id}-room-beam)`} />
      </g>
      <g data-scene-depth="hallway">
        <path d="M6 193V107l24 10v49Z" fill="#476563" />
        <path d="m10 179 6-56 10 5v36Z" fill="#95b4a2" />
        <path d="m11 181 13-20M11 172l14-15" stroke="#dfddbd" strokeWidth="1" />
      </g>
      <RoomFurniture room={room.id} accent={room.accent} />
      {!compact && (
        <>
          <path d="m46 79 34-1 6 5-36 2Z" fill="#dcc29c" />
          <path d="M50 85h36v4H50Z" fill="#8b836f" />
          <path d="m112 181 48-2 10 10-58 4Z" fill="#e5c49b" />
          <path
            d="M112 193h58v5h-58Zm5 5v14m45-14v14"
            fill="#a28a6c"
            stroke="#897664"
            strokeWidth="2"
          />
          <path d="M68 222q35-15 76 0l13 13H54Z" fill={room.accent} opacity=".7" />
          <path d="m67 230 11-6h58l11 6Z" fill="none" stroke="#eeddb9" strokeWidth="1" />
        </>
      )}
      <g data-scene-cue="time" transform="translate(204 47)">
        <circle r="13" fill="#d5bf97" />
        <circle r="10.5" fill="#fff6dc" />
        <path
          d="M0-7v1M7 0H6M0 7V6M-7 0h1M0-6v6l4 2"
          stroke="#677c7d"
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}
