interface ModeNavProps {
  readonly current: 'studio' | 'go';
}

export function ModeNav({ current }: ModeNavProps) {
  return (
    <nav className="mode-nav" aria-label="Switch mode">
      <a href="#/studio" aria-current={current === 'studio' ? 'page' : undefined}>
        Studio
      </a>
      <a href="#/go" aria-current={current === 'go' ? 'page' : undefined}>
        Go
      </a>
    </nav>
  );
}
