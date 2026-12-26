import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import menuIcon from '@/assets/admin/icon-menu.svg';
import searchIcon from '@/assets/admin/icon-search.svg';
import sidebarIcon from '@/assets/admin/icon-sidebar.svg';
import tagIcon from '@/assets/admin/icon-tag.svg';
import closeIcon from '@/assets/auth/icon-close.svg';
import { NotificationBell } from '@/components/notifications';
import { SEARCH_PLACEHOLDER, SearchDialog } from '@/components/search-dialog';
import { cn } from '@/lib/cn';
import { usePhone } from '@/lib/use-phone';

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
  // On a phone the sidebar is a menu. It is open on one screen only, so a link closes it.
  const { key } = useLocation();
  const [menuKey, setMenuKey] = useState<string | null>(null);
  // A phone has the name in the top bar and the breadcrumb above the title (Figma 02 – Mobile).
  const phone = usePhone();

  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside
        className={cn(
          'sticky top-0 flex h-dvh shrink-0 flex-col gap-6 overflow-y-auto bg-white pb-4 max-md:hidden',
          collapsed ? 'w-[76px]' : 'w-[260px]',
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-line px-4',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          {!collapsed && <Brand />}
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
            className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-ink"
          >
            <img src={sidebarIcon} alt="" width={20} height={20} />
          </button>
        </div>
        <Sidebar collapsed={collapsed} className="px-4" />
      </aside>
      {menuKey === key && <PhoneMenu onClose={() => setMenuKey(null)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar phone={phone} onOpenMenu={() => setMenuKey(key)} />
        <main className="flex-1 px-4 pt-5 pb-8 md:px-5 md:pt-7">
          {phone && <Breadcrumb phone />}
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Brand() {
  return <p className="font-display text-xl text-ink">BALLBANDARS</p>;
}

/** The black circle at the right of a phone's top bar: ☰ opens the menu, ✕ closes it. */
function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={open ? 'Close menu' : 'Open menu'}
      aria-haspopup={open ? undefined : 'dialog'}
      onClick={onClick}
      className="grid size-[38px] shrink-0 cursor-pointer place-items-center rounded-full bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:hidden"
    >
      {open ? (
        <img
          src={closeIcon}
          alt=""
          width={20}
          height={20}
          className="brightness-0 invert"
        />
      ) : (
        <img src={menuIcon} alt="" width={20} height={20} />
      )}
    </button>
  );
}

/** A phone's top bar (Figma 01 – Mobile): the name, the bell and the menu button. */
function PhoneBar({ open, onMenu }: { open: boolean; onMenu: () => void }) {
  return (
    // 12px above and below the 38px buttons, then the line: 63px (Figma 08b – Mobile).
    <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-white px-4 py-3">
      <Brand />
      <div className="flex items-center gap-3">
        <NotificationBell />
        <MenuButton open={open} onClick={onMenu} />
      </div>
    </div>
  );
}

/** The menu over the whole screen, for phones (Figma 01a – Mobile). */
function PhoneMenu({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    ref.current?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label="Menu"
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-white text-ink outline-none open:flex open:flex-col"
    >
      <PhoneBar open onMenu={onClose} />
      <Sidebar
        collapsed={false}
        phone
        className="min-h-0 overflow-y-auto px-1 pt-3 pb-6"
      />
    </dialog>
  );
}

/** The search, the menu and the signed-in admin: in the sidebar, or the phone's menu. */
function Sidebar({
  collapsed,
  phone = false,
  className,
}: {
  collapsed: boolean;
  /** In the phone's menu, whose sides are narrower: the admin lines up with the items. */
  phone?: boolean;
  className: string;
}) {
  const labelClass = collapsed ? 'sr-only' : 'flex-1 truncate';
  // The narrow sidebar shows icons only, so their names move to a tooltip.
  const tooltip = (label: string) => (collapsed ? label : undefined);

  return (
    <>
      <div
        className={cn('flex flex-1 flex-col justify-between gap-6', className)}
      >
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
          <Account collapsed={collapsed} className={phone ? 'px-3' : ''} />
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
    </>
  );
}

/**
 * A phone has the sidebar's search under the title of the Dashboard and Booking requests. Its text
 * is Figma 25c – Mobile's: the API finds players and clubs too.
 */
export function PhoneSearch() {
  return usePhone() ? (
    <SearchBox collapsed={false} placeholder="ID, name, player or club" />
  ) : null;
}

/** Opens the search pop-up. On a searched list it shows the search (Figma 25c). */
function SearchBox({
  collapsed,
  placeholder = SEARCH_PLACEHOLDER,
}: {
  collapsed: boolean;
  placeholder?: string;
}) {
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
          {applied || placeholder}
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
function Account({
  collapsed,
  className,
}: {
  collapsed: boolean;
  className: string;
}) {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => unwrap(api.GET('/admin/auth/me')),
  });
  return (
    <div className={cn('flex items-center gap-2.5 py-1.5', className)}>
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

/** The bar above the screen: the breadcrumb and the bell, or on a phone the name, bell and menu. */
function TopBar({
  phone,
  onOpenMenu,
}: {
  phone: boolean;
  onOpenMenu: () => void;
}) {
  if (phone) {
    return (
      <header className="sticky top-0 z-20">
        <PhoneBar open={false} onMenu={onOpenMenu} />
      </header>
    );
  }
  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-ink/12 px-4 md:px-5">
      {/* Shown below 768px, until the layout above takes over. */}
      <MenuButton open={false} onClick={onOpenMenu} />
      <Breadcrumb />
      <NotificationBell />
    </header>
  );
}

/**
 * "Dashboard / Booking requests". In the top bar, or on a phone above the title, where a screen
 * with only one name has none (Figma 01 and 02 – Mobile).
 */
function Breadcrumb({ phone = false }: { phone?: boolean }) {
  const crumbs = useMatches().flatMap(({ id, pathname, params, handle }) => {
    if (!handle) return [];
    const { crumb } = handle as Crumb;
    const name = typeof crumb === 'function' ? crumb(params) : crumb;
    return [{ id, pathname, name }];
  });
  if (phone && crumbs.length < 2) return null;

  return (
    <nav aria-label="Breadcrumb" className={phone ? 'mb-2' : 'min-w-0 flex-1'}>
      <ol
        className={cn(
          'flex flex-wrap gap-x-2 leading-[1.4] font-semibold text-muted uppercase',
          phone ? 'text-xs' : 'text-sm',
        )}
      >
        {crumbs.map((crumb, index) => (
          <li key={crumb.id} className="flex min-w-0 gap-2">
            {index > 0 && <span aria-hidden>/</span>}
            {index === crumbs.length - 1 ? (
              <span aria-current="page" className="truncate text-ink">
                {crumb.name}
              </span>
            ) : (
              <Link to={crumb.pathname} className="truncate hover:text-ink">
                {crumb.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The title of a screen and the line under it. On a phone, under the breadcrumb, Figma puts 8px
 * between them (02 – Mobile), and 4px on the Dashboard, which has none (01 – Mobile).
 * `wide`: on a phone the line takes the whole width (Figma 18 to 23 – Mobile). `large`: the title
 * is as large there as on a desktop (18 – Mobile).
 */
export function PageHeading({
  title,
  wide = false,
  large = false,
  children,
}: {
  title: string;
  wide?: boolean;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex max-w-[891px] flex-col gap-1 max-md:[main>nav+*_&]:gap-2">
      <h1
        className={cn(
          'text-[28px] leading-[1.27] font-semibold',
          !large && 'max-md:text-2xl max-md:leading-[30px]',
        )}
      >
        {title}
      </h1>
      {/* Figma's text box is narrower on some phone screens, so the lines break where it shows them. */}
      <p
        className={cn(
          'text-sm leading-[1.4] text-body',
          !wide && 'max-md:max-w-[330px]',
        )}
      >
        {children}
      </p>
    </div>
  );
}
