import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { errorMessage, fieldErrors, unwrap } from '@/api/errors';
import type { paths } from '@/api/schema';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';

type Settings =
  paths['/admin/settings']['get']['responses'][200]['content']['application/json'];

/**
 * Settings · Booking notification email (Figma 23a v2), edited in its row. Enter or leaving the
 * field saves a changed address; Escape puts the saved one back.
 */
export function NotificationEmailField({
  current,
  label,
}: {
  current: string;
  label: string;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const errorId = useId();
  /** What the admin typed; null while the field shows the saved address. */
  const [draft, setDraft] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (email: string) =>
      unwrap(
        api.PUT('/admin/settings/notification-email', {
          body: { notification_email: email },
        }),
      ),
    onSuccess: (data) => {
      queryClient.setQueryData<Settings>(
        ['settings'],
        (old) =>
          old && {
            ...old,
            admin_account: {
              ...old.admin_account,
              notification_email: data.notification_email,
            },
          },
      );
      setDraft(null);
      toast(data.message);
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  const value = draft ?? current;
  const error = save.error
    ? (fieldErrors(save.error).notification_email ?? errorMessage(save.error))
    : undefined;

  function commit() {
    const email = value.trim();
    if (email === current) {
      setDraft(null);
      save.reset();
      return;
    }
    // Not twice for one address: Enter saves, and leaving the field right after must not.
    if (save.isPending || (save.isError && save.variables === email)) return;
    save.mutate(email);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    commit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Escape') return;
    setDraft(null);
    save.reset();
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex w-[230px] max-w-full flex-col gap-1.5"
    >
      <input
        type="email"
        name="notification_email"
        autoComplete="email"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className={cn(
          'h-10 w-full rounded-lg border px-3 text-sm leading-[18px] font-semibold text-ink outline-none focus-visible:border-ink',
          error
            ? 'border-danger bg-danger-bg focus-visible:border-danger'
            : 'border-line bg-white',
        )}
      />
      {error && (
        <p
          id={errorId}
          className="text-[13px] leading-4 font-normal text-danger"
        >
          {error}
        </p>
      )}
    </form>
  );
}
