export function getSelectedText(): string {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return '';
  return selection.toString().trim();
}

export function getSelectionCoords(): { x: number; y: number } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  if (!rects || rects.length === 0) return null;
  const rect = rects[0];
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    x: rect.left + rect.width / 2 + window.scrollX,
    y: rect.top + rect.height + window.scrollY,
  };
}
