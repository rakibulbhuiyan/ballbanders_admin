import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { api } from '@/api/client';
import { errorMessage, fieldErrors, unwrap } from '@/api/errors';
import {
  AuthHeading,
  AuthLayout,
  BackToSignIn,
} from '@/components/auth-layout';
import { Button, primaryButtonClass } from '@/components/button';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';

/** What "Check your email" shows. Passed in the route state. */
export type ResetLinkSent = { email: string; expiresInMinutes: number };

/** POST /admin/auth/forgot-password. Always 202, so it never reveals which emails exist. */
export function useSendResetLink() {
  return useMutation({
    mutationFn: (email: string) =>
      unwrap(api.POST('/admin/auth/forgot-password', { body: { email } })),
  });
}

/** Figma 00d Forgot password. */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(
    (location.state as { email?: string } | null)?.email ?? '',
  );
  const [error, setError] = useState<string>();
  const send = useSendResetLink();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    send.mutate(email, {
      onSuccess: (data) =>
        navigate('/forgot-password/sent', {
          state: {
            email: data.email,
            expiresInMinutes: data.expires_in_minutes,
          } satisfies ResetLinkSent,
        }),
      onError: (err) => setError(fieldErrors(err).email ?? errorMessage(err)),
    });
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="flex flex-col items-center gap-9">
        <div className="flex w-full flex-col gap-8">
          <AuthHeading title="Reset your password">
            Enter your admin email and we’ll send you a link to set a new
            password.
          </AuthHeading>
          <TextField
            label="Email"
            type="email"
            name="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={error}
          />
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          <Button type="submit" loading={send.isPending}>
            Send reset link
          </Button>
          <BackToSignIn />
        </div>
      </form>
    </AuthLayout>
  );
}

/** Figma 00e Reset link sent. */
export function ResetLinkSentPage() {
  const location = useLocation();
  const toast = useToast();
  const sent = location.state as ResetLinkSent | null;
  const resend = useSendResetLink();
  const [resendError, setResendError] = useState<string>();

  if (!sent) return <Navigate to="/forgot-password" replace />;

  return (
    <AuthLayout>
      <div className="flex flex-col items-center gap-9">
        <div className="w-full">
          <AuthHeading title="Check your email">
            We sent a reset link to {sent.email}. The link expires in{' '}
            {sent.expiresInMinutes} minutes.
          </AuthHeading>
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          <Link to="/sign-in" className={primaryButtonClass}>
            Back to sign in
          </Link>
          <p className="text-sm leading-[1.4]">
            <span className="text-muted">Didn’t get the email? </span>
            <button
              type="button"
              disabled={resend.isPending}
              onClick={() => {
                setResendError(undefined);
                // Each new link replaces the last one, so only the newest email works.
                resend.mutate(sent.email, {
                  onSuccess: () =>
                    toast(`We sent a new link to ${sent.email}.`),
                  onError: (err) => setResendError(errorMessage(err)),
                });
              }}
              className="cursor-pointer font-medium text-ink underline decoration-from-font underline-offset-2 disabled:cursor-wait disabled:opacity-60"
            >
              Resend link
            </button>
          </p>
          {resendError && (
            <p className="text-[13px] leading-[1.4] text-danger">
              {resendError}
            </p>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}
