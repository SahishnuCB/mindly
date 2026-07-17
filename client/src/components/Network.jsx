const nodes = [
  { x: 2, y: 18 },
  { x: 18, y: 7 },
  { x: 33, y: 10 },
  { x: 48, y: 30 },
  { x: 65, y: 22 },
  { x: 82, y: 38 },
  { x: 95, y: 15 },

  { x: 12, y: 72 },
  { x: 28, y: 58 },
  { x: 45, y: 74 },
  { x: 61, y: 60 },
  { x: 79, y: 82 },
  { x: 96, y: 68 },

  { x: 22, y: 90 },
  { x: 40, y: 92 },
  { x: 58, y: 88 },
  { x: 74, y: 95 },

  { x: 10, y: 40 },
  { x: 24, y: 28 },
  { x: 38, y: 44 },
  { x: 55, y: 52 },
  { x: 70, y: 44 },
  { x: 88, y: 55 },
];

const links = [
  [0,1],[1,2],[2,3],[3,4],[4,5],[5,6],
  [7,8],[8,9],[9,10],[10,11],[11,12],
  [13,14],[14,15],[15,16],
  [17,18],[18,19],[19,20],[20,21],[21,22],

  [2,19],
  [4,21],
  [5,10],
  [8,18],
  [3,20],
  [9,15],
  [1,17],
];

export default function NetworkBackground() {
  return (
    <svg
      className="network-bg"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      <defs>
        <filter id="glow">
          <feGaussianBlur stdDeviation="0.3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {links.map(([a, b], i) => (
        <line
          key={i}
          x1={nodes[a].x}
          y1={nodes[a].y}
          x2={nodes[b].x}
          y2={nodes[b].y}
        />
      ))}

      {nodes.map((n, i) => (
        <circle
          key={i}
          cx={n.x}
          cy={n.y}
          r={i % 6 === 0 ? 0.6 : 0.4}
        />
      ))}
    </svg>
  );
}