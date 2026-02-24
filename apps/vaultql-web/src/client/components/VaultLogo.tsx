/**
 * VaultLogo -- pixel-art safe/vault door in cyanotype style.
 *
 * Renders a 16x16 pixel grid as SVG rects. The design depicts a rectangular
 * safe door with combination dial, T-handle, and corner rivets.
 * Colors use cyanotype tones: prussian blue, mid cyan, and bright highlight.
 */

const PRUSSIAN = '#003c73';
const CYAN = '#4fc3f7';
const HIGHLIGHT = '#b3e5fc';

type Pixel = 0 | 1 | 2 | 3;

// 0 = empty, 1 = prussian (door body), 2 = cyan (frame/structure), 3 = highlight (rivets/dial center)
// Rectangular safe: frame, combination dial (upper-left), L-handle (right), corner bolts
const GRID: Pixel[][] = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15
  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], //  0  frame
  [2, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 2], //  1  corner bolts
  [2, 1, 1, 1, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2], //  2  dial top arc
  [2, 1, 1, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 2], //  3  dial ring
  [2, 1, 1, 2, 1, 1, 3, 1, 1, 2, 1, 1, 1, 1, 1, 2], //  4  dial center dot
  [2, 1, 1, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 2], //  5  dial ring
  [2, 1, 1, 1, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2], //  6  dial bottom arc
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], //  7
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1, 2], //  8  handle horizontal bar
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 2], //  9  handle vertical
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 2], // 10  handle vertical
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 2], // 11  handle end
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], // 12
  [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], // 13
  [2, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 2], // 14  corner bolts
  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], // 15  frame
];

const COLOR_MAP: Record<Pixel, string> = {
  0: 'transparent',
  1: PRUSSIAN,
  2: CYAN,
  3: HIGHLIGHT,
};

const GAP = 0.5;
const GRID_SIZE = 16;

export function VaultLogo({ size = 40 }: { size?: number }) {
  const cellSize = size / GRID_SIZE;
  const rectSize = cellSize - GAP;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="VaultQL logo"
      style={{
        filter: 'drop-shadow(0 0 6px rgba(79, 195, 247, 0.4))',
        flexShrink: 0,
      }}
    >
      {GRID.map((row, y) =>
        row.map((pixel, x) => {
          if (pixel === 0) return null;
          return (
            <rect
              key={`${x}-${y}`}
              x={x * cellSize + GAP / 2}
              y={y * cellSize + GAP / 2}
              width={rectSize}
              height={rectSize}
              fill={COLOR_MAP[pixel]}
              rx={0.3}
            />
          );
        }),
      )}
    </svg>
  );
}
