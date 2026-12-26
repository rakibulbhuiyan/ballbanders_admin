import type { ReactNode } from 'react';
import { compactButtonClass } from '@/components/button';

/**
 * The dark bar at the bottom of the window while something is not saved (Figma 21a). On a phone it
 * is 8px from the edges, with the buttons under the text (21 v3a and 23a1 – Mobile).
 */
export function ChangeBar({
  summary,
  detail,
  action,
  isSaving,
  onCancel,
}: {
  /** "1 unsaved change" */
  summary: string;
  /** "Raw Footage · $150 → $160" */
  detail?: string | null;
  /** The button on the right. */
  action: ReactNode;
  isSaving: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 max-md:bottom-2 max-md:px-2">
      <section
        aria-label="Unsaved changes"
        className="pointer-events-auto flex w-[560px] max-w-full flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-2xl bg-ink py-2.5 pr-2.5 pl-5 font-normal text-white shadow-[0_8px_24px_-8px_#12120e66] max-md:w-full max-md:flex-col max-md:items-stretch max-md:gap-3 max-md:rounded-[14px] max-md:px-4 max-md:py-3.5"
      >
        <output className="block min-w-0 flex-1 basis-48 max-md:basis-auto">
          <span className="block text-sm leading-[18px] font-semibold max-md:leading-5">
            {summary}
          </span>
          {detail && (
            <span className="mt-0.5 block text-xs leading-4 wrap-anywhere text-white/60 max-md:leading-[15px] max-md:text-[#bfbfba]">
              {detail}
            </span>
          )}
        </output>
        <div className="flex gap-2.5 max-md:gap-2 max-md:*:flex-1">
          <button
            type="button"
            disabled={isSaving}
            onClick={onCancel}
            className={`${compactButtonClass.onDark} max-md:border-white/30`}
          >
            Cancel
          </button>
          {action}
        </div>
      </section>
    </div>
  );
}
