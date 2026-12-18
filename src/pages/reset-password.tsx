import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api } from '@/api/client';
import { ApiError, errorMessage, fieldErrors, unwrap } from '@/api/errors';
import { session } from '@/api/session';
import {
  AuthHeading,
  AuthLayout,
  BackToSignIn,
} from '@/components/auth-layout';
import { Button, primaryButtonClass } from '@/components/button';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';
import { useSendResetLink, type ResetLinkSent } from '@/pages/forgot-password';

/**
 * The link in the reset email: /reset-password?token=…
 * Checks the token first, then shows 00f Set new password, or 00h when the link has expired.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  // Set when the link runs out while the form is open.
  const [expiredOnSubmit, setExpiredOnSubmit] = useState<ApiError | null>(null);

  const verify = useQuery({
    queryKey: ['reset-token', token],
    queryFn: () =>
      unwrap(
        api.POST('/admin/auth/password-reset/verify', { body: { token } }),
      ),
    enabled: token !== '',
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if (!token) return <LinkInvalid />;
  if (verify.isPending) return <AuthLayout>{null}</AuthLayout>;

  const problem = expiredOnSubmit ?? verify.error;
  if (problem instanceof ApiError && problem.code === 'reset_link_expired') {
    return <LinkExpired error={problem} />;
  }
  if (problem instanceof ApiError && problem.code === 'reset_link_invalid') {
    return <LinkInvalid message={problem.message} />;
  }
  if (verify.isError) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center gap-9">
          <div className="w-full">
            <AuthHeading title="Something went wrong">
              {errorMessage(verify.error)}
            </AuthHeading>
          </div>
          <Button onClick={() => verify.refetch()} loading={verify.isFetching}>
            Try again
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return <SetNewPassword token={token} onExpired={setExpiredOnSubmit} />;
}

type PasswordErrors = { new_password?: string; confirm_password?: string };

/** Figma 00f Set new password. Success goes to 00g: Sign in with the toast. */
function SetNewPassword({
  token,
  onExpired,
}: {
  token: string;
  onExpired: (error: ApiError) => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<PasswordErrors>({});

  const reset = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/auth/password-reset', {
          body: {
            token,
            new_password: newPassword,
            confirm_password: confirmPassword,
          },
        }),
      ),
    onSuccess: (data) => {
      // The admin is signed out everywhere, this browser included.
      session.clear();
      toast(data.message);
      navigate('/sign-in', { replace: true });
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        (error.code === 'reset_link_expired' ||
          error.code === 'reset_link_invalid')
      ) {
        onExpired(error);
        return;
      }
      const fields = fieldErrors(error);
      setErrors(
        fields.new_password || fields.confirm_password
          ? {
              new_password: fields.new_password,
              confirm_password: fields.confirm_password,
            }
          : { confirm_password: errorMessage(error) },
      );
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    reset.mutate();
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="flex flex-col gap-9">
        <div className="flex flex-col gap-8">
          <AuthHeading title="Set a new password">
            Use at least 8 characters, with one number.
          </AuthHeading>
          <div className="flex flex-col gap-5">
            <TextField
              label="New password"
              type="password"
              name="new_password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              error={errors.new_password}
            />
            <TextField
              label="Confirm new password"
              type="password"
              name="confirm_password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              error={errors.confirm_password}
            />
          </div>
        </div>
        <Button type="submit" loading={reset.isPending}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}

/** Figma 00h Reset link expired. "Send a new link" goes to 00e. */
function LinkExpired({ error }: { error: ApiError }) {
  const navigate = useNavigate();
  const send = useSendResetLink();
  const email =
    typeof error.details.email === 'string' ? error.details.email : '';
  const [sendError, setSendError] = useState<string>();

  return (
    <AuthLayout>
      <div className="flex flex-col items-center gap-9">
        <div className="w-full">
          <AuthHeading title="This link has expired">
            {error.message}
          </AuthHeading>
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          {email ? (
            <Button
              loading={send.isPending}
              onClick={() =>
                send.mutate(email, {
                  onSuccess: (data) =>
                    navigate('/forgot-password/sent', {
                      replace: true,
                      state: {
                        email: data.email,
                        expiresInMinutes: data.expires_in_minutes,
                      } satisfies ResetLinkSent,
                    }),
                  onError: (err) => setSendError(errorMessage(err)),
                })
              }
            >
              Send a new link
            </Button>
          ) : (
            <Link to="/forgot-password" className={primaryButtonClass}>
              Send a new link
            </Link>
          )}
          {sendError && (
            <p className="text-[13px] leading-[1.4] text-danger">{sendError}</p>
          )}
          <BackToSignIn />
        </div>
      </div>
    </AuthLayout>
  );
}

/** A link that was already used or replaced by a newer one. Not drawn in Figma: kept like 00h. */
function LinkInvalid({ message }: { message?: string }) {
  return (
    <AuthLayout>
      <div className="flex flex-col items-center gap-9">
        <div className="w-full">
          <AuthHeading title="This link no longer works">
            {message ??
              'The reset link is missing or incomplete. Ask for a new one.'}
          </AuthHeading>
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          <Link to="/forgot-password" className={primaryButtonClass}>
            Send a new link
          </Link>
          <BackToSignIn />
        </div>
      </div>
    </AuthLayout>
  );
}
