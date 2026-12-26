import { useState } from 'react';
import { Dialog } from '@/components/dialog';

/** The final files were sent: the last step of a booking that is paid in full (Figma 15a). */
export function MarkDeliveredDialog({
  requestNumber,
  customerName,
  customerEmail,
  loading,
  onConfirm,
  onClose,
}: {
  requestNumber: string;
  customerName: string;
  /** Left out when it is not known. */
  customerEmail?: string;
  loading: boolean;
  onConfirm: (note?: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  return (
    <Dialog
      title={`Mark ${requestNumber} as delivered?`}
      description={`Confirm the final files were sent to ${customerName}. The booking moves from Paid in full to Delivered.`}
      confirmLabel="Mark as delivered"
      loading={loading}
      onConfirm={() => onConfirm(note.trim() || undefined)}
      onClose={onClose}
    >
      <label className="mt-5 block text-[13px] leading-[18px] font-medium">
        Delivery note (optional)
        <textarea
          value={note}
          maxLength={1000}
          placeholder={`e.g. Sent by Google Drive link${customerEmail ? ` to ${customerEmail}` : ''}`}
          onChange={(event) => setNote(event.target.value)}
          className="mt-2 block h-[72px] w-full resize-none rounded-lg border border-line px-3 py-2.5 text-[13px] leading-[18px] font-normal outline-none placeholder:text-muted focus-visible:border-ink"
        />
      </label>
    </Dialog>
  );
}
