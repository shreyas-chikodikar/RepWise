import type { Muscle } from "../../domain/catalogue";

// Each shape is half of an original, symmetric front or rear muscle diagram.
const front: Partial<Record<Muscle, string>> = {
  Shoulders: "M13 29 Q24 27 24 43 L18 41 Z",
  Chest: "M1 33 Q9 28 13 31 L17 41 Q12 49 1 44Z",
  Biceps: "M18 42 L24 44 Q27 55 23 58 Q17 55 18 42Z",
  Core: "M1 46 L15 46 L11 64 L13 70 L1 77Z",
  Quads: "M1 78 L14 69 Q20 84 11 108 L6 108 Q2 95 1 78Z",
  Calves: "M6 112 L12 111 Q15 118 10 135 L7 135Z",
};
const rear: Partial<Record<Muscle, string>> = {
  Shoulders: "M12 30 Q24 27 24 43 L17 40Z",
  Back: "M1 24 L13 30 L17 42 L11 63 L1 68Z",
  Triceps: "M18 41 L24 44 Q27 54 22 59 Q17 54 18 41Z",
  Glutes: "M1 69 L11 64 Q18 74 14 83 Q6 86 1 81Z",
  Hamstrings: "M2 83 Q8 87 15 84 L11 108 L6 108Z",
  Calves: "M6 111 L11 110 Q17 121 10 134 L7 134 Q3 124 6 111Z",
};
export function MuscleMap({ muscle }: { muscle: Muscle }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 134 150" className="w-28 max-w-full shrink-0 text-aqua">
      {[front, rear].map((side, i) => (
        <g
          key={side === front ? "front" : "back"}
          transform={`translate(${i ? 100 : 34} 0)`}
          fill="#59636c"
        >
          <ellipse cy="14" rx="8" ry="11" />
          {[1, -1].map((sign) => (
            <g key={sign} transform={`scale(${sign} 1)`}>
              <path d="M0 20 H5 L6 26 L18 30 L24 40 L25 56 Q30 64 29 74 L31 82 L27 86 L23 78 L24 74 L19 59 L16 45 L11 63 Q20 76 12 106 L12 114 L10 136 L14 144 L6 144 L5 135 L5 107 L0 80Z" />
              {Object.entries(side).map(([name, d]) => (
                <path
                  key={name}
                  d={d}
                  fill={muscle === name ? "currentColor" : "#939da5"}
                  stroke="#30363c"
                  strokeWidth=".85"
                />
              ))}
              {side === front && (
                <path d="M1 53 L10 52 M1 60 L9 59 M1 67 L8 66" fill="none" stroke="#30363c" />
              )}
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
