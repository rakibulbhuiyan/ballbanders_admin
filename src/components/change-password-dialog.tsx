import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import { errorMessage, fieldErrors, unwrap } from '@/api/errors';
import { session } from '@/api/session';
import { Dialog } from '@/components/dialog';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';

const fields = [
  {
    name: 'current_password',
    label: 'Current password',
    autoComplete: 'current-password',
  },
  {
    name: 'new_password',
    label: 'New password',
    autoComplete: 'new-password',
    hint: 'At least 8 characters, with one number.',
  },
  {
    name: 'confirm_password',
    label: 'Confirm new password',
    autoComplete: 'new-password',
  },
] as const;

/** Figma 23b, 23c when the current password is wrong, then 23d. */
export function ChangePasswordDialog({
  email,
  onClose,
}: {
  email?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const formId = useId();
  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const change = useMutation({
    mutationFn: () =>
      unwrap(api.POST('/admin/settings/change-password', { body: passwords })),
    onSuccess: (data) => {
      // Every session has ended, this one too. The new tokens keep this device signed in.
      session.save(data);
      toast(data.message);
      onClose();
    },
  });

  const errors = fieldErrors(change.error);
  if (change.error && !fields.some(({ name }) => errors[name])) {
    errors.confirm_password = errorMessage(change.error);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    change.mutate();
  }

  return (
    <Dialog
      title="Change password"
      description="You’ll stay signed in on this device after the change."
      confirmLabel="Update password"
      loading={change.isPending}
      formId={formId}
      onClose={onClose}
    >
      <form id={formId} onSubmit={submit} className="mt-7 flex flex-col gap-4">
        {/* Tells password managers which account this is. */}
        <input
          type="email"
          autoComplete="username"
          value={email ?? ''}
          readOnly
          hidden
        />
        {fields.map(({ name, ...field }) => (
          <TextField
            key={name}
            {...field}
            type="password"
            name={name}
            compact
            required
            value={passwords[name]}
            onChange={(event) =>
              setPasswords({ ...passwords, [name]: event.target.value })
            }
            error={errors[name]}
          />
        ))}
      </form>
    </Dialog>
  );
}
