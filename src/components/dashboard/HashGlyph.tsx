"use client";

/**
 * Deterministic QR-style glyph derived from a hash. It is a visual verification pattern,
 * not a scannable QR code: the full hash is shown beside it for real verification.
 */
export default function HashGlyph({ hash, size = 96 }: { hash: string; size?: number }) {
  const N = 21;
  const bits: boolean[] = [];
  for (let i = 0; i < N * N; i++) {
    const nib = parseInt(hash[i % hash.length] ?? "0", 16);
    bits.push(((nib >> (i % 4)) & 1) === 1);
  }
  const inFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
  const finder = (ox: number, oy: number) => (
    <g key={`${ox}-${oy}`}>
      <rect x={ox} y={oy} width={7} height={7} fill="#fff" />
      <rect x={ox + 1} y={oy + 1} width={5} height={5} fill="#000" />
      <rect x={ox + 2} y={oy + 2} width={3} height={3} fill="#fff" />
    </g>
  );
  return (
    <svg width={size} height={size} viewBox={`-1 -1 ${N + 2} ${N + 2}`} role="img" aria-label="Verification glyph" className="rounded bg-black">
      <rect x={-1} y={-1} width={N + 2} height={N + 2} fill="#000" />
      {bits.map((on, i) => {
        const x = i % N;
        const y = Math.floor(i / N);
        return on && !inFinder(x, y) ? <rect key={i} x={x} y={y} width={1} height={1} fill="#fff" /> : null;
      })}
      {finder(0, 0)}
      {finder(N - 7, 0)}
      {finder(0, N - 7)}
    </svg>
  );
}
