export interface CornerObstacleRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface StackOffsetParams {
  baseBottom: number;
  position: 'bottom-right' | 'bottom-left';
  viewportWidth: number;
  viewportHeight: number;
  obstacles: CornerObstacleRect[];
  gap?: number;
}

/**
 * Computes the CSS `bottom` offset (in px) needed so the chat widget launcher
 * sits cleanly above any existing floating icon (such as a WhatsApp button)
 * anchored in the same bottom corner.
 */
export function computeStackedBottomOffset({
  baseBottom,
  position,
  viewportWidth,
  viewportHeight,
  obstacles,
  gap = 12,
}: StackOffsetParams): number {
  const safeBase = Math.max(12, Math.min(240, Math.round(baseBottom || 20)));
  const maxAllowedBottom = Math.max(safeBase, Math.min(240, viewportHeight - 140));
  let resolvedBottom = safeBase;

  for (const rect of obstacles) {
    // Ignore invisible elements, full-width cookie bars/footers, or tall sidebars
    if (rect.width < 16 || rect.height < 16 || rect.width > 260 || rect.height > 180) {
      continue;
    }

    // Must sit in the bottom corner zone
    if (rect.top >= viewportHeight || rect.bottom <= viewportHeight - 240) {
      continue;
    }

    const inSameCorner =
      position === 'bottom-left'
        ? rect.left <= 180 && rect.right <= 280
        : viewportWidth - rect.right <= 180 && rect.left >= viewportWidth - 280;

    if (!inSameCorner) continue;

    const obstacleTopFromBottom = Math.ceil(viewportHeight - rect.top);
    const candidate = obstacleTopFromBottom + gap;
    if (candidate > resolvedBottom) {
      resolvedBottom = candidate;
    }
  }

  return Math.min(resolvedBottom, maxAllowedBottom);
}
