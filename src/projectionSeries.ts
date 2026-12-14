/** Projection totals used by the wealth chart, excluding travel-dedicated accounts.
 * Values are in cents, as in the projection engine. Travel remains a separate series.
 * The net line applies only the tax assumptions configured on wealth accounts.
 */
export function projectionChartSeries<T extends {
  current: number;
  wealth: number;
  wealthNet: number;
  travel: number;
}>(points: readonly T[]) {
  return points.map(point => ({
    ...point,
    patrimonyExcludingTravel: point.current + point.wealth,
    patrimonyAfterTaxExcludingTravel: point.current + point.wealthNet,
  }));
}

/**
 * Allège la courbe pour qu'elle reste fluide au doigt : au plus `max` points,
 * en gardant toujours le premier et le dernier mois.
 */
export function sampleProjectionPoints<T>(points: readonly T[], max = 61): T[] {
  if (points.length <= max) return [...points];
  const step = Math.ceil((points.length - 1) / (max - 1));
  const kept = points.filter((_, i) => i % step === 0);
  if (kept[kept.length - 1] !== points[points.length - 1]) kept.push(points[points.length - 1]);
  return kept;
}
