import type { StudioTool } from '../components/VenueCanvas';
import { ToolIcon } from '../components/Icons';

interface ToolPaletteProps {
  readonly tool: StudioTool;
  readonly onTool: (tool: StudioTool) => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onOpenDiff: () => void;
  readonly onOpenPrint: () => void;
  readonly onOpenQr: () => void;
}

const TOOLS: readonly { id: StudioTool; label: string; title: string; danger?: boolean }[] = [
  { id: 'select', label: 'Sel', title: 'Select & drag nodes (V)' },
  { id: 'pan', label: 'Pan', title: 'Pan map (H)' },
  { id: 'node', label: 'Node', title: 'Add junction node (N)' },
  { id: 'edge', label: 'Link', title: 'Connect two nodes (E)' },
  { id: 'close', label: 'Close', title: 'Close or reopen corridor (C)', danger: true },
  { id: 'sign', label: 'Sign', title: 'Suppress a sign face (S)', danger: true },
  { id: 'route', label: 'Route', title: 'Pick destination to trace (R)' },
];

export function ToolPalette({
  tool,
  onTool,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenDiff,
  onOpenPrint,
  onOpenQr,
}: ToolPaletteProps) {
  return (
    <nav className="tool-rail" aria-label="Drafting tools">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          className="tool-btn"
          aria-pressed={tool === t.id}
          data-danger={t.danger ? 'true' : undefined}
          title={t.title}
          onClick={() => onTool(t.id)}
        >
          <ToolIcon name={t.id} size={17} />
          <span>{t.label}</span>
        </button>
      ))}
      <div className="tool-rail-sep" aria-hidden="true" />
      <button type="button" className="tool-btn" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)">
        <ToolIcon name="undo" size={16} />
        <span>Undo</span>
      </button>
      <button type="button" className="tool-btn" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Y)">
        <ToolIcon name="redo" size={16} />
        <span>Redo</span>
      </button>
      <div className="tool-rail-sep" aria-hidden="true" />
      <button type="button" className="tool-btn" onClick={onOpenDiff} title="Before & After signage diff">
        <ToolIcon name="diff" size={17} />
        <span>Diff</span>
      </button>
      <button type="button" className="tool-btn" onClick={onOpenPrint} title="Printable sign package">
        <ToolIcon name="print" size={17} />
        <span>Print</span>
      </button>
      <button type="button" className="tool-btn" onClick={onOpenQr} title="QR checkpoint posters">
        <ToolIcon name="qr" size={17} />
        <span>QR</span>
      </button>
    </nav>
  );
}
