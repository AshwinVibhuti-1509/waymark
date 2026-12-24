import { BrandMark } from '../components/Icons';

export interface BarLink {
  readonly href: string;
  readonly label: string;
}

/** The bar of the plain screens. The way to the other role always stands at the end. */
export function AppBar({ role, links, current, other }: { readonly role: string; readonly links: readonly BarLink[]; readonly current: string; readonly other: BarLink }) {
  return (
    <header className="pr-bar" data-role={role}>
      <a href="#/" className="pr-brand" aria-label="WAYMARK start page">
        <span className="atlas-brand-mark"><BrandMark size={17} /></span>
        <span className="atlas-brand-copy">
          <span className="atlas-brand-name">WAYMARK</span>
          <span className="atlas-brand-sub">{role}</span>
        </span>
      </a>
      <nav className="pr-nav" aria-label={`${role} pages`}>
        {links.map((link) => (
          <a key={link.href} href={link.href} aria-current={link.href === current ? 'page' : undefined}>{link.label}</a>
        ))}
      </nav>
      <a className="pr-switch" href={other.href}>{other.label}</a>
    </header>
  );
}

export const PARTICIPANT_LINKS: readonly BarLink[] = [
  { href: '#/explore', label: 'Explore' },
  { href: '#/tasks', label: 'Tasks' },
];
export const HOST_LINKS: readonly BarLink[] = [
  { href: '#/host', label: 'Overview' },
  { href: '#/host/activities', label: 'Activities' },
  { href: '#/host/progress', label: 'Progress' },
  { href: '#/host/toolkit', label: 'Toolkit' },
  { href: '#/studio', label: 'Advanced' },
];
