export type Edge = { start: number; end: number };
export type Picking = { range?: Edge; complete?: boolean };

// Both taps include the entire timed unit, even when choosing the end first.
export function selectEdge(current: Picking, edge: Edge): Picking {
  if (!current.range || current.complete) return { range: edge };
  return {
    complete: true,
    range: {
      start: Math.min(current.range.start, edge.start),
      end: Math.max(current.range.end, edge.end),
    },
  };
}

export type StrokeCue = Edge & { id: string; group?: number; stroke?: number };
export type SelectionCue = Edge & { ids: string[] };

// Consecutive strokes form a single selectable unit. A printed repeat can
// revisit the same group later, so never combine by group number alone.
export function selectionCues(strokes: StrokeCue[]): SelectionCue[] {
  const cues: SelectionCue[] = [];
  let previous: StrokeCue | undefined;
  for (const stroke of strokes) {
    if (stroke.group !== undefined && previous?.group === stroke.group &&
        stroke.stroke! > previous.stroke!) {
      const cue = cues[cues.length - 1];
      cue.ids.push(stroke.id);
      cue.end = stroke.end;
    } else {
      cues.push({ ids: [stroke.id], start: stroke.start, end: stroke.end });
    }
    previous = stroke;
  }
  return cues;
}
