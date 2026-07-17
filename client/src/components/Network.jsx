import "./Network.css";

const nodes = [
  // Upper-left cluster
  { id: 1, x: 70, y: 125, r: 6, hub: true },
  { id: 2, x: 155, y: 72, r: 4 },
  { id: 3, x: 247, y: 112, r: 5 },
  { id: 4, x: 205, y: 214, r: 4 },
  { id: 5, x: 96, y: 246, r: 3.5 },

  // Small left-middle cluster
  { id: 6, x: 42, y: 415, r: 4 },
  { id: 7, x: 138, y: 372, r: 7, hub: true },
  { id: 8, x: 226, y: 448, r: 4 },
  { id: 9, x: 120, y: 526, r: 3.5 },

  // Upper-right cluster
  { id: 10, x: 1265, y: 91, r: 4 },
  { id: 11, x: 1368, y: 142, r: 7, hub: true },
  { id: 12, x: 1498, y: 105, r: 4 },
  { id: 13, x: 1530, y: 224, r: 5 },
  { id: 14, x: 1412, y: 276, r: 4 },
  { id: 15, x: 1316, y: 217, r: 3.5 },

  // Right-middle cluster
  { id: 16, x: 1472, y: 397, r: 4 },
  { id: 17, x: 1540, y: 470, r: 7, hub: true },
  { id: 18, x: 1438, y: 548, r: 4 },
  { id: 19, x: 1347, y: 486, r: 3.5 },

  // Bottom-left cluster
  { id: 20, x: 114, y: 710, r: 5 },
  { id: 21, x: 228, y: 662, r: 3.5 },
  { id: 22, x: 304, y: 749, r: 7, hub: true },
  { id: 23, x: 206, y: 828, r: 4 },
  { id: 24, x: 65, y: 799, r: 3.5 },

  // Bottom-right cluster
  { id: 25, x: 1244, y: 730, r: 4 },
  { id: 26, x: 1340, y: 665, r: 6, hub: true },
  { id: 27, x: 1450, y: 716, r: 4 },
  { id: 28, x: 1518, y: 818, r: 5 },
  { id: 29, x: 1376, y: 850, r: 3.5 },

  // Random isolated nodes
  { id: 30, x: 360, y: 86, r: 3 },
  { id: 31, x: 1187, y: 332, r: 3.5 },
  { id: 32, x: 389, y: 604, r: 3 },
  { id: 33, x: 1170, y: 810, r: 3 },
];

const connections = [
  [1, 2],
  [1, 5],
  [1, 3],
  [2, 3],
  [3, 4],
  [4, 5],

  [6, 7],
  [7, 8],
  [7, 9],
  [8, 9],

  [10, 11],
  [11, 12],
  [11, 14],
  [11, 15],
  [12, 13],
  [13, 14],
  [14, 15],

  [16, 17],
  [17, 18],
  [17, 19],
  [18, 19],

  [20, 21],
  [20, 24],
  [21, 22],
  [22, 23],
  [22, 24],
  [23, 24],

  [25, 26],
  [26, 27],
  [26, 29],
  [27, 28],
  [28, 29],
];

function Network() {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));

  return (
    <div className="network-bg" aria-hidden="true">
      <svg
        className="network-svg"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <filter
            id="mindly-node-glow"
            x="-300%"
            y="-300%"
            width="700%"
            height="700%"
          >
            <feGaussianBlur stdDeviation="5" result="blur" />

            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <linearGradient
            id="mindly-line-gradient"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="50%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
        </defs>

        <g className="network-lines">
          {connections.map(([fromId, toId], index) => {
            const from = nodeMap.get(fromId);
            const to = nodeMap.get(toId);

            if (!from || !to) {
              return null;
            }

            return (
              <line
                key={`${fromId}-${toId}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                className={`network-line line-delay-${index % 5}`}
              />
            );
          })}
        </g>

        <g className="network-nodes">
          {nodes.map((node, index) => (
            <g
              key={node.id}
              className={`network-node node-delay-${index % 6}`}
            >
              {node.hub && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r * 3.2}
                  className="node-glow"
                />
              )}

              <circle
                cx={node.x}
                cy={node.y}
                r={node.r * 1.65}
                className="node-ring"
              />

              <circle
                cx={node.x}
                cy={node.y}
                r={node.r}
                className={node.hub ? "node-core node-core-hub" : "node-core"}
                filter={node.hub ? "url(#mindly-node-glow)" : undefined}
              />
            </g>
          ))}
        </g>
      </svg>

      <div className="network-center-mask" />
      <div className="network-edge-fade" />
    </div>
  );
}

export default Network;