type Point = { x: number; y: number };
type Triangle = { left: Point; right: Point; apex: Point };

const clamp = (number: number, lower: number, upper: number) => Math.min(upper, Math.max(lower, number));

/** Project the apex onto its base line; all geometry stays in the app-owned viewBox. */
export function getTriangleAltitude({ left, right, apex }: Triangle) {
  const bx = right.x - left.x;
  const by = right.y - left.y;
  const baseSquared = bx * bx + by * by;
  if (!Number.isFinite(baseSquared) || baseSquared < 16 * 16) return null;
  const t = ((apex.x - left.x) * bx + (apex.y - left.y) * by) / baseSquared;
  const foot = { x: left.x + t * bx, y: left.y + t * by };
  const height = Math.hypot(apex.x - foot.x, apex.y - foot.y);
  if (!Number.isFinite(height) || height < 12 ||
    foot.x < 9 || foot.x > 91 || foot.y < 9 || foot.y > 91) return null;

  const perpendicular = { x: (apex.x - foot.x) / height, y: (apex.y - foot.y) / height };
  const baseLength = Math.sqrt(baseSquared);
  const towards = t <= 0.5 ? 1 : -1;
  const along = { x: towards * bx / baseLength, y: towards * by / baseLength };
  const marker = [
    { x: foot.x + perpendicular.x * 4.5, y: foot.y + perpendicular.y * 4.5 },
    { x: foot.x + (perpendicular.x + along.x) * 4.5, y: foot.y + (perpendicular.y + along.y) * 4.5 },
    { x: foot.x + along.x * 4.5, y: foot.y + along.y * 4.5 },
  ];
  const extensionStart = t < 0 ? left : t > 1 ? right : null;
  return {
    foot, marker, extensionStart,
    apexLabel: { x: clamp(apex.x + perpendicular.x * 7, 12, 88), y: clamp(apex.y + perpendicular.y * 7, 8, 92) },
    baseLabel: {
      x: clamp((left.x + right.x) / 2 - perpendicular.x * 10, 12, 88),
      y: clamp((left.y + right.y) / 2 - perpendicular.y * 10, 8, 92),
    },
  };
}
