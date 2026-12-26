import { useState, type ChangeEvent } from 'react';
import type { EventImage } from '@/api/events';
import arrowIcon from '@/assets/admin/icon-arrow-right.svg';
import type { ControlProps } from '@/components/form-field';
import { cn } from '@/lib/cn';
import { fileSize } from '@/lib/format';

/** Figma 19b: the box to upload an image in. 19c: the image, with Replace. */
export function ImageField({
  image,
  uploading,
  onPick,
  ...control
}: ControlProps & {
  image: EventImage | null;
  uploading: boolean;
  onPick: (file: File) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const pick = (file?: File) => {
    if (file && !uploading) onPick(file);
  };
  const input = (
    <input
      {...control}
      type="file"
      accept="image/jpeg,image/png"
      disabled={uploading}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        pick(event.target.files?.[0]);
        // So the same file can be picked again after an error.
        event.target.value = '';
      }}
      className="sr-only"
    />
  );
  const linkClass =
    'border-b border-ink text-[13px] leading-4 font-medium text-ink';

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        pick(event.dataTransfer.files[0]);
      }}
    >
      {image ? (
        <div
          className={cn(
            'flex items-center gap-3 rounded-lg border p-[7px] pr-3',
            dragging ? 'border-ink' : 'border-line',
          )}
        >
          <img
            src={image.url}
            alt=""
            className="h-12 w-[72px] shrink-0 rounded-md bg-canvas object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] leading-[18px] font-medium">
              {image.file_name}
            </p>
            <p className="text-xs leading-[15px] text-muted">
              {`${image.width} × ${image.height} · ${fileSize(image.size_bytes)}`}
            </p>
          </div>
          <label className="relative shrink-0 cursor-pointer rounded-xs py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
            {input}
            <span className={linkClass}>
              {uploading ? 'Uploading…' : 'Replace'}
            </span>
          </label>
        </div>
      ) : (
        <label
          className={cn(
            'relative flex min-h-[116px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed bg-[#fafafa] px-4 py-5 text-center text-muted has-focus-visible:outline-2 has-focus-visible:outline-ink max-md:px-2',
            control['aria-invalid']
              ? 'border-danger'
              : dragging
                ? 'border-ink'
                : 'border-ink/12',
          )}
        >
          {input}
          <span className="grid size-8 place-items-center rounded-full border border-line bg-white">
            <img
              src={arrowIcon}
              alt=""
              width={10}
              height={8}
              className="-rotate-90"
            />
          </span>
          <span className="mt-1.5 text-[13px] leading-4">
            {uploading ? (
              'Uploading…'
            ) : (
              <>
                <span className={linkClass}>Upload image</span> or drag it here
              </>
            )}
          </span>
          <span className="mt-1.5 text-xs leading-[15px]">
            JPG or PNG · 1200 × 800 px recommended · max 5 MB
          </span>
        </label>
      )}
    </div>
  );
}
