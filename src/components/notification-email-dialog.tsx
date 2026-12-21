import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { errorMessage, fieldErrors, unwrap } from '@/api/errors';
import { Dialog } from '@/components/dialog';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';

/**
 * Settings · Notification email. Figma has no screen for it, so it follows Change password
 * (23b): one field, saved at once, then a toast.
 */
export function NotificationEmailDialog({
  current,
  onClose,
}: {
  current: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const formId = useId();
  const [email, setEmail] = useState(current);
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT('/admin/settings/notification-email', {
          body: { notification_email: email },
        }),
      ),
    onSuccess: (data) => {
      toast(data.message);
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      onClose();
    },
  });

  const error = save.error
    ? (fieldErrors(save.error).notification_email ?? errorMessage(save.error))
    : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Dialog
      title="Change notification email"
      description="New requests, payments and cancellations are emailed here from now on. You still sign in with the same email."
      confirmLabel="Save email"
      loading={save.isPending}
      formId={formId}
      onClose={onClose}
    >
      <form id={formId} onSubmit={submit} className="mt-7 flex flex-col gap-4">
        <TextField
          label="Notification email"
          type="email"
          name="notification_email"
          autoComplete="email"
          compact
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={error}
        />
      </form>
    </Dialog>
  );
}
