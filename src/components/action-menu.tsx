import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import moreIcon from '@/assets/admin/icon-more.svg';
import { cn } from '@/lib/cn';

export type MenuItem = {
  label: string;
  /** Red: the last resort. */
  danger?: boolean;
  /** Has a line above it. */
  divided?: boolean;
} & ({ to: string } | { onSelect: () => void });

/** The ⋯ button and its menu. */
export function ActionMenu({
  label,
  items,
  disabled = false,
  variant = 'row',
}: {
  /** What the button is called for screen readers: "Actions for R-1050". */
  label: string;
  items: MenuItem[];
  disabled?: boolean;
  /**
   * `page`: the white circle beside the title of a page. `card`: the outlined circle in the header
   * of a card on a phone, with a narrower menu and larger items (Figma 02 – Mobile).
   */
  variant?: 'row' | 'page' | 'card';
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const circle = variant !== 'row';

  function closeAndFocus() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-progress disabled:opacity-40',
          variant === 'row' && 'relative z-10 -m-2 p-2 hover:bg-canvas',
          variant === 'page' && 'grid size-9 place-items-center bg-white',
          variant === 'card' &&
            'grid size-9 place-items-center border border-line bg-white hover:bg-canvas',
        )}
      >
        <img
          src={moreIcon}
          alt=""
          width={18}
          height={18}
          // Larger beside the title on a phone (Figma 11 – Mobile).
          className={cn(variant === 'page' && 'max-md:size-6')}
        />
      </button>
      {open && (
        <Menu
          anchor={buttonRef}
          inset={circle ? 0 : 8}
          gap={circle ? 8 : 0}
          label={label}
          className={cn(
            variant === 'card' ? 'w-[200px]' : 'w-60',
            // Figma 22 – Mobile.
            variant === 'page' && 'max-md:w-[258px]',
          )}
          onClose={() => setOpen(false)}
          onEscape={closeAndFocus}
        >
          {items.map((item) => {
            const props = {
              role: 'menuitem',
              tabIndex: -1,
              className: cn(
                'block w-full cursor-pointer rounded-lg text-left font-medium outline-none hover:bg-canvas focus-visible:bg-canvas',
                variant === 'card'
                  ? 'px-3 py-2.5 text-sm leading-5'
                  : 'px-2.5 py-2 text-[13px] leading-4 whitespace-nowrap max-md:py-[9px]',
                item.danger ? 'text-danger' : 'text-ink',
              ),
            };
            return (
              <div key={item.label} role="none">
                {item.divided && <hr className="border-line" />}
                {'to' in item ? (
                  <Link {...props} to={item.to}>
                    {item.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    {...props}
                    onClick={() => {
                      closeAndFocus();
                      item.onSelect();
                    }}
                  >
                    {item.label}
                  </button>
                )}
              </div>
            );
          })}
        </Menu>
      )}
    </>
  );
}

/**
 * Sits under the button, right edges aligned, or above it near the bottom of the window.
 * Drawn on the body, because the tables scroll sideways and would cut it off.
 */
function Menu({
  anchor,
  inset,
  gap,
  label,
  className,
  onClose,
  onEscape,
  children,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  /** The padding around the button's icon, so the menu lines up with the icon. */
  inset: number;
  /** The space between the button and the menu. */
  gap: number;
  label: string;
  /** The menu's width. */
  className: string;
  onClose: () => void;
  onEscape: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = ref.current;
    const button = anchor.current?.getBoundingClientRect();
    if (!menu || !button) return;
    const height = menu.offsetHeight + gap;
    const fitsBelow = button.bottom + height <= window.innerHeight;
    const top = fitsBelow ? button.bottom + gap : button.top - height;
    menu.style.top = `${Math.max(0, top)}px`;
    menu.style.left = `${Math.max(8, button.right - inset - menu.offsetWidth)}px`;
    menu
      .querySelector<HTMLElement>('[role=menuitem]')
      ?.focus({ preventScroll: true });
  }, [anchor, inset, gap]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !anchor.current?.contains(target))
        onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]'),
    ];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: index <= 0 ? items.length - 1 : index - 1,
      Home: 0,
      End: items.length - 1,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      items[next]?.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      onEscape();
    }
  }

  return createPortal(
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        'fixed z-40 rounded-xl border border-line bg-white p-1.5 shadow-[0_8px_24px_0_#0000001a]',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}
