interface EntryActionsProps {
  index: number;
  count: number;
  // What the entry is called on the Remove button, for example "project".
  noun: string;
  // Given for entries that have an order of their own, which can then be moved.
  onMove?: (offset: -1 | 1) => void;
  onRemove: () => void;
}

export function EntryActions({ index, count, noun, onMove, onRemove }: EntryActionsProps) {
  return (
    <div className="row">
      {onMove && count > 1 && (
        <>
          <button
            type="button"
            className="plain"
            disabled={index === 0}
            onClick={() => {
              onMove(-1);
            }}
          >
            Move {noun} up
          </button>
          <button
            type="button"
            className="plain"
            disabled={index === count - 1}
            onClick={() => {
              onMove(1);
            }}
          >
            Move {noun} down
          </button>
        </>
      )}
      <button type="button" className="plain" onClick={onRemove}>
        Remove {noun}
      </button>
    </div>
  );
}
