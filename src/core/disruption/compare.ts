import type {
  DestinationId,
  SignageDifference,
  SignageSpecification,
  SignDifference,
  SignDirection,
  SignFace,
} from '../../contracts';

/** Compares what is printed. Semantics: docs/CONTRACTS.md, section 7. */
export function compareSignage(before: SignageSpecification, after: SignageSpecification): SignageDifference {
  const old = new Map(before.faces.map((face) => [face.id, face]));
  const current = new Map(after.faces.map((face) => [face.id, face]));
  const ids = [...new Set([...old.keys(), ...current.keys()])].sort();

  return {
    faces: ids.map((faceId): SignDifference => {
      const was = old.get(faceId);
      const is = current.get(faceId);
      if (!was) return { status: 'required', faceId, after: is! };
      if (!is) return { status: 'obsolete', faceId, before: was };
      const destinationIds = changedDestinations(was, is);
      return destinationIds.length === 0
        ? { status: 'unchanged', faceId, before: was, after: is }
        : { status: 'modified', faceId, before: was, after: is, destinationIds };
    }),
  };
}

function changedDestinations(before: SignFace, after: SignFace): readonly DestinationId[] {
  const was = printedLines(before);
  const is = printedLines(after);
  return [...new Set([...was.keys(), ...is.keys()])].filter((id) => was.get(id) !== is.get(id)).sort();
}

/** For each destination, everything the face shows about it, in a comparable form. */
function printedLines(face: SignFace): ReadonlyMap<DestinationId, string> {
  const lines = new Map<DestinationId, string[]>();
  for (const direction of face.directions) {
    const arrow = printedArrow(direction);
    for (const item of direction.items) {
      const line = JSON.stringify([item.label, item.profiles, arrow]);
      lines.set(item.destinationId, [...(lines.get(item.destinationId) ?? []), line]);
    }
  }
  return new Map([...lines].map(([id, shown]) => [id, shown.sort().join('\n')]));
}

function printedArrow({ turn, heading, transition, outgoingEdgeId }: SignDirection): unknown {
  if (transition) return [transition.by, transition.change, transition.toFloorId];
  if (turn !== null) return turn;
  if (heading !== null) return Math.round(heading) % 360;
  // Nothing describes the way except the connection itself.
  return ['edge', outgoingEdgeId];
}
