// Pieces of the great buildings that more than one file makes (landmarks.js, castles.js).

const TAU = Math.PI * 2;
// Rings of light turning round a spire, as in the picture the realm follows.
export function halo(s, y, r, color, { beam = 0 } = {}) {
  [
    [1, 0.05, 1],
    [0.72, -0.08, 0.8],
    [1.28, 0.03, 0.55],
  ].forEach(([k, spin, glow], i) =>
    s.part(0, y + i * 0.5, 0, { spin: [0, spin, 0], bob: [0.5, 7 + i] }, (c) => {
      c.paint('rune', color, { glow });
      const parts = 3 + i;
      for (let j = 0; j < parts; j++)
        c.tube(
          Array.from({ length: 14 }, (_, q) => {
            const a = ((j + (q / 13) * 0.82) / parts) * TAU;
            return [Math.sin(a) * r * k, 0, Math.cos(a) * r * k];
          }),
          r * (i ? 0.012 : 0.024),
          4,
        );
      for (let j = 0; j < 24; j++)
        c.at(0, 0, 0, { turn: (j / 24) * TAU }, () =>
          c.box(0, -r * 0.01, r * k * 0.93, r * 0.012, r * 0.02, r * 0.05),
        );
    }),
  );
  if (beam)
    s.paint('holo', color, { glow: 0.5 }).prism(0, y - r * 0.2, 0, 8, r * 0.035, r * 0.02, beam, {
      dark: 1,
    });
}
