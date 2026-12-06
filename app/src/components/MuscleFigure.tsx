/**
 * Schematic body (front and back) with the selected muscle highlighted in red (D27).
 * Shapes are drawn for the figure's left half and mirrored, so both sides stay symmetric.
 */

type Shape = { d: string };

// ---- Silhouette (shared by both views) ----
const BODY: string[] = [
  // torso
  'M51,29 L44,30 C36,31 29,32 25,37 C23,44 25,52 28,58 C31,70 34,84 35,96 C34,104 32,112 32,124 L51,126 Z',
  // upper arm
  'M25,37 C20,41 18,50 18,60 C17,68 18,76 19,82 L28,82 C29,74 30,66 30,58 C28,50 27,43 25,37 Z',
  // forearm
  'M19,81 C16,90 15,101 15,111 L22,111 C24,101 27,91 28,81 Z',
  // hand
  'M15,110 C13,116 14,122 17,124 C20,124 22,118 22,110 Z',
  // thigh
  'M32,120 C30,136 32,151 35,166 L47,166 C48,151 50,136 51,124 Z',
  // lower leg
  'M35,165 C32,178 35,192 37,204 L45,204 C47,192 48,178 47,165 Z',
  // foot
  'M37,203 C34,206 33,209 35,210 L46,210 C46,207 46,205 45,203 Z',
];

// ---- Muscles: front view ----
const FRONT: Record<string, Shape[]> = {
  upper_back_traps: [{ d: 'M50,30 L45,30 C41,32 37,34 33,36 C39,36 45,35 50,35 Z' }],
  upper_chest: [{ d: 'M50,36 C44,35 37,36 32,39 C31,42 31,45 32,47 C38,46 44,46 50,47 Z' }],
  mid_lower_chest: [{ d: 'M50,48 C44,47 38,47 32,48 C32,54 34,59 38,61 C42,62 46,61 50,60 Z' }],
  front_delts: [{ d: 'M31,38 C28,38 26,40 25,43 C25,48 26,52 27,55 C29,52 31,47 32,43 Z' }],
  side_delts: [{ d: 'M25,37 C21,39 19,44 19,50 C20,53 22,55 24,56 C24,50 24,43 26,38 Z' }],
  biceps: [{ d: 'M27,57 C24,60 21,66 21,72 C21,76 23,79 25,80 C27,75 29,68 29,61 Z' }],
  forearms: [{ d: 'M20,84 C18,91 17,99 17,106 L21,106 C23,99 25,91 26,84 Z' }],
  rectus_abdominis: [{ d: 'M50,63 L43,64 C42,74 42,88 43,104 C45,108 48,110 50,110 Z' }],
  obliques: [{ d: 'M41,64 C36,63 33,64 31,66 C33,76 35,88 36,100 C38,102 40,103 42,103 C41,90 41,76 41,64 Z' }],
  quads: [{ d: 'M34,128 C32,140 34,152 37,162 L46,162 C47,152 48,140 49,130 C44,126 38,126 34,128 Z' }],
  calves: [{ d: 'M36,171 C35,178 36,186 38,192 L40,192 C40,184 39,177 38,171 Z' }],
};

// ---- Muscles: back view ----
const BACK: Record<string, Shape[]> = {
  upper_back_traps: [{ d: 'M50,27 C47,30 42,33 33,37 C36,41 40,45 42,50 C45,56 48,62 50,66 Z' }],
  lats: [{ d: 'M41,50 C37,48 33,49 30,52 C32,64 34,78 37,90 C41,88 45,84 49,80 C47,70 44,60 41,50 Z' }],
  lower_back: [{ d: 'M50,82 L44,86 C42,94 42,104 43,112 L50,114 Z' }],
  rear_delts: [{ d: 'M32,38 C28,38 26,40 25,43 C25,48 26,52 27,55 C30,52 32,46 33,42 Z' }],
  side_delts: [{ d: 'M25,37 C21,39 19,44 19,50 C20,53 22,55 24,56 C24,50 24,43 26,38 Z' }],
  triceps: [{ d: 'M27,57 C24,60 21,66 21,73 C21,77 22,79 24,80 C27,75 29,68 29,60 Z' }],
  forearms: [{ d: 'M20,84 C18,91 17,99 17,106 L21,106 C23,99 25,91 26,84 Z' }],
  glutes: [{ d: 'M50,108 C44,106 37,108 34,113 C32,120 34,128 40,130 C45,131 49,129 50,126 Z' }],
  hamstrings: [{ d: 'M35,134 C33,144 35,154 37,162 L46,162 C47,154 48,144 49,134 C45,132 39,132 35,134 Z' }],
  calves: [{ d: 'M36,169 C33,175 34,183 37,189 C40,190 43,188 45,184 C46,178 46,172 44,168 C41,167 38,167 36,169 Z' }],
};

function Half({ shapes }: { shapes: string[] }) {
  return (
    <>
      {shapes.map((d) => <path key={d} d={d} />)}
      <g transform="translate(100 0) scale(-1 1)">
        {shapes.map((d) => <path key={d} d={d} />)}
      </g>
    </>
  );
}

function View({ muscles, target, label, x }: { muscles: Record<string, Shape[]>; target: string; label: string; x: number }) {
  const ids = Object.keys(muscles);
  return (
    <g transform={`translate(${x} 0)`}>
      <ellipse className="mf-body" cx="50" cy="15" rx="9" ry="11" />
      <rect className="mf-body" x="45" y="22" width="10" height="10" />
      <g className="mf-body"><Half shapes={BODY} /></g>
      {ids.map((id) => (
        <g key={id} className={id === target ? 'mf-muscle is-target' : 'mf-muscle'}>
          <Half shapes={muscles[id].map((s) => s.d)} />
        </g>
      ))}
      <text className="mf-label" x="50" y="226" textAnchor="middle">{label}</text>
    </g>
  );
}

export default function MuscleFigure({ muscleId, label }: { muscleId: string; label: string }) {
  return (
    <svg className="muscle-figure" viewBox="0 0 210 232" role="img" aria-label={`מיקום השריר: ${label}`}>
      <View muscles={FRONT} target={muscleId} label="מלפנים" x={110} />
      <View muscles={BACK} target={muscleId} label="מאחור" x={0} />
    </svg>
  );
}
