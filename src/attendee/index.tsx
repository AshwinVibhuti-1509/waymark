import type { CheckpointTarget } from '../core';

/** WAYMARK Go. Entry point for WM-01U; the export name and props are fixed. */
export interface GoAppProps {
  /** Set when the app was opened from a checkpoint QR code. Not yet checked against an event. */
  readonly scanned: CheckpointTarget | null;
}

export function GoApp({ scanned }: GoAppProps) {
  return (
    <>
      <p>WAYMARK Go is not implemented yet.</p>
      {scanned && (
        <p>
          Checkpoint link read: event {scanned.eventId}, checkpoint {scanned.checkpointId}.
        </p>
      )}
    </>
  );
}
