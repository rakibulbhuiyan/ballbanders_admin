import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useMatches,
  useSearchParams,
  type Params,
} from 'react-router';
import { api, signOut } from '@/api/client';
import { unwrap } from '@/api/errors';
import avatar from '@/assets/admin/avatar.png';
import bellIcon from '@/assets/admin/icon-bell.svg';
import calendarIcon from '@/assets/admin/icon-calendar.svg';
import cardIcon from '@/assets/admin/icon-card.svg';
import externalIcon from '@/assets/admin/icon-external.svg';
import flagIcon from '@/assets/admin/icon-flag.svg';
import gearIcon from '@/assets/admin/icon-gear.svg';
import homeActiveIcon from '@/assets/admin/icon-home-active.svg';
import homeIcon from '@/assets/admin/icon-home.svg';
import inboxActiveIcon from '@/assets/admin/icon-inbox-active.svg';
import inboxIcon from '@/assets/admin/icon-inbox.svg';
import logOutIcon from '@/assets/admin/icon-log-out.svg';
import searchIcon from '@/assets/admin/icon-search.svg';
import sidebarIcon from '@/assets/admin/icon-sidebar.svg';
import tagIcon from '@/assets/admin/icon-tag.svg';
import { SEARCH_PLACEHOLDER, SearchDialog } from '@/components/search-dialog';
import { cn } from '@/lib/cn';

/** A route's `handle`: its name in the breadcrumb. */
export type Crumb = {
  /** A name, or how to make it from the address (R-1050). */
  crumb: string | ((params: Params) => ReactNode);
};

type NavItem = {
  to: string;
  label: string;
  icon: string;
  /** The white icon. Figma has one for the screens built so far; others are inverted. */
  activeIcon?: string;
};

const menu: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: homeIcon, activeIcon: homeActiveIcon },
  {
    to: '/booking-requests',
    label: 'Booking requests',
    icon: inboxIcon,
    activeIcon: inboxActiveIcon,
  },
  { to: '/schedule', label: 'Coverage schedule', icon: calendarIcon },
  { to: '/events', label: 'Events', icon: flagIcon },
  { to: '/payments', label: 'Payments', icon: cardIcon },
  { to: '/pricing', label: 'Pricing & rules', icon: tagIcon },
];
const settings: NavItem = {
  to: '/settings',
  label: 'Settings',
  icon: gearIcon,
};

const itemClass =
  'flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm leading-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
const idleItemClass = `${itemClass} font-medium text-body hover:bg-canvas`;

/** The sidebar and the top bar around every signed-in screen. */
export function AppShell() {
  // Tablets start with the narrow sidebar, so the tables get the room.
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1024);

  return (
    <div className="flex min-h-dvh bg-canvas">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 px-5 pt-7 pb-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const labelClass = collapsed ? 'sr-only' : 'flex-1 truncate';
  // The narrow sidebar shows icons only, so their names move to a tooltip.
  const tooltip = (label: string) => (collapsed ? label : undefined);

  return (
    <aside
      className={cn(
        'sticky top-0 flex h-dvh shrink-0 flex-col gap-6 overflow-y-auto bg-white pb-4',
        collapsed ? 'w-[76px]' : 'w-[260px]',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-line px-4',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        {!collapsed && (
          <p className="font-display text-xl text-ink">BALLBANDARS</p>
        )}
        <button
          type="button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          onClick={onToggle}
          className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-ink"
        >
          <img src={sidebarIcon} alt="" width={20} height={20} />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-6 px-4">
        <div className="flex flex-col gap-4">
          <SearchBox collapsed={collapsed} />
          <nav aria-label="Main" className="flex flex-col gap-6">
            <NavGroup title="MENU" collapsed={collapsed}>
              {menu.map((item) => (
                <SidebarLink key={item.to} item={item} collapsed={collapsed} />
              ))}
            </NavGroup>
            <NavGroup title="MANAGE" collapsed={collapsed}>
              <SidebarLink item={settings} collapsed={collapsed} />
              <a
                href="https://ballbandars.com"
                target="_blank"
                rel="noreferrer"
                title={tooltip('View website')}
                className={idleItemClass}
              >
                <img src={externalIcon} alt="" width={20} height={20} />
                <span className={labelClass}>View website</span>
              </a>
            </NavGroup>
          </nav>
        </div>

        <div className="flex flex-col gap-2">
          <Account collapsed={collapsed} />
          <div className="h-px bg-line" />
          <button
            type="button"
            title={tooltip('Sign out')}
            onClick={() => void signOut()}
            className={idleItemClass}
          >
            <img src={logOutIcon} alt="" width={20} height={20} />
            <span className={labelClass}>Sign out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

/** Opens the search pop-up. On a searched list it shows the search (Figma 25c). */
function SearchBox({ collapsed }: { collapsed: boolean }) {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const applied =
    pathname === '/booking-requests' ? (params.get('search') ?? '') : '';
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={applied ? `Search: ${applied}` : 'Search'}
        aria-haspopup="dialog"
        title={collapsed ? 'Search' : undefined}
        onClick={() => setOpen(true)}
        className={cn(
          itemClass,
          'font-medium ring-1 ring-line ring-inset hover:bg-canvas',
          applied ? 'text-ink' : 'text-muted',
        )}
      >
        <img src={searchIcon} alt="" width={20} height={20} />
        <span className={collapsed ? 'sr-only' : 'flex-1 truncate'}>
          {applied || SEARCH_PLACEHOLDER}
        </span>
      </button>
      {open && (
        <SearchDialog initialText={applied} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function NavGroup({
  title,
  collapsed,
  children,
}: {
  title: string;
  collapsed: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p
        className={cn(
          'px-3 text-xs leading-[15px] font-medium text-muted',
          collapsed && 'sr-only',
        )}
      >
        {title}
      </p>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

function SidebarLink({
  item,
  collapsed,
}: {
  item: NavItem;
  collapsed: boolean;
}) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        isActive
          ? `${itemClass} bg-ink font-semibold text-white`
          : idleItemClass
      }
    >
      {({ isActive }) => (
        <>
          <img
            src={isActive ? (item.activeIcon ?? item.icon) : item.icon}
            alt=""
            width={20}
            height={20}
            className={cn(
              isActive && !item.activeIcon && 'brightness-0 invert',
            )}
          />
          <span className={collapsed ? 'sr-only' : 'flex-1 truncate'}>
            {item.label}
          </span>
        </>
      )}
    </NavLink>
  );
}

/** Who is signed in. */
function Account({ collapsed }: { collapsed: boolean }) {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => unwrap(api.GET('/admin/auth/me')),
  });
  return (
    <div className="flex items-center gap-2.5 py-1.5">
      {/* The crop is the design's: the photo is wider than the circle. */}
      <div className="relative size-9 shrink-0 overflow-hidden rounded-full">
        <img
          src={avatar}
          alt=""
          className="absolute top-[-1.47%] left-[-59.31%] h-[112.5%] w-[168.6%] max-w-none"
        />
      </div>
      {!collapsed && (
        <div className="flex min-h-[38px] min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm leading-[18px] font-medium">
              {me.data?.name}
            </p>
            <span className="rounded-md bg-green-bg px-1 py-0.5 text-[10px] leading-3 font-medium text-green">
              Admin
            </span>
          </div>
          <p className="truncate text-[13px] leading-[18px] text-muted">
            {me.data?.email}
          </p>
        </div>
      )}
    </div>
  );
}

function TopBar() {
  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => unwrap(api.GET('/admin/notifications/unread-count')),
  });
  const hasUnread = (unread.data?.unread_count ?? 0) > 0;
  const crumbs = useMatches().flatMap(({ id, pathname, params, handle }) => {
    if (!handle) return [];
    const { crumb } = handle as Crumb;
    const name = typeof crumb === 'function' ? crumb(params) : crumb;
    return [{ id, pathname, name }];
  });

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-ink/12 px-5">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap gap-x-2 text-sm leading-[1.4] font-semibold text-muted uppercase">
          {crumbs.map((crumb, index) => (
            <li key={crumb.id} className="flex gap-2">
              {index > 0 && <span aria-hidden>/</span>}
              {index === crumbs.length - 1 ? (
                <span aria-current="page" className="text-ink">
                  {crumb.name}
                </span>
              ) : (
                <Link to={crumb.pathname} className="hover:text-ink">
                  {crumb.name}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <Link
        to="/notifications"
        aria-label={hasUnread ? 'Notifications (new)' : 'Notifications'}
        className="relative grid size-[38px] shrink-0 place-items-center rounded-full bg-white focus-visible:outline-2 focus-visible:outline-ink"
      >
        <img src={bellIcon} alt="" width={20} height={20} />
        {hasUnread && (
          <span className="absolute top-[2.5px] left-7 size-2.5 rounded-full bg-danger shadow-[0_2px_5px_-1px_#0000001f]" />
        )}
      </Link>
    </header>
  );
}

/** The title of a screen and the line under it. */
export function PageHeading({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex max-w-[891px] flex-col gap-1">
      <h1 className="text-[28px] leading-[1.27] font-semibold">{title}</h1>
      <p className="text-sm leading-[1.4] text-body">{children}</p>
    </div>
  );
}
