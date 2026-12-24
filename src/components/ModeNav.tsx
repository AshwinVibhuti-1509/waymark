interface ModeNavProps {
  readonly current: 'studio' | 'go';
}

export function ModeNav({ current }: ModeNavProps) {
  // The advanced tools lead back to the simple host pages, the event guide to the participant's.
  const [first, second] =
    current === 'studio'
      ? [{ href: '#/host', label: 'Host' }, { href: '#/explore', label: 'Participant' }]
      : [{ href: '#/explore', label: 'Explore' }, { href: '#/tasks', label: 'Tasks' }];
  return (
    <nav className="mode-nav" aria-label={current === 'studio' ? 'Leave the advanced tools' : 'Participant pages'}>
      <a href={first.href}>{first.label}</a>
      <a href={second.href}>{second.label}</a>
    </nav>
  );
}
