import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '@/api/client';
import { ApiError, errorMessage, fieldErrors, unwrap } from '@/api/errors';
import { session } from '@/api/session';
import { AuthHeading, AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';

type Errors = { email?: string; password?: string };

/** Figma 00 Sign in, 00b password shown, 00c wrong password. */
export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  // Set by sign_in_locked: Sign in stays off until then (5 failed tries, PRD 10.1).
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  useEffect(() => {
    if (lockedUntil === null) return;
    const timer = setTimeout(
      () => {
        setLockedUntil(null);
        setErrors({});
      },
      Math.max(0, lockedUntil - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [lockedUntil]);

  const signIn = useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      unwrap(api.POST('/admin/auth/sign-in', { body })),
    onSuccess: (data) => {
      session.save(data);
      queryClient.setQueryData(['me'], data.admin);
      navigate(from, { replace: true });
    },
    onError: (error) => {
      const fields = fieldErrors(error);
      if (fields.email || fields.password) {
        setErrors({ email: fields.email, password: fields.password });
        return;
      }
      if (error instanceof ApiError && error.code === 'sign_in_locked') {
        const until = Date.parse(String(error.details.locked_until ?? ''));
        if (!Number.isNaN(until)) setLockedUntil(until);
      }
      // invalid_credentials: one message under the password, never which one was wrong.
      setErrors({ password: errorMessage(error) });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    signIn.mutate({ email, password });
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="flex flex-col gap-9">
        <div className="flex flex-col gap-8">
          <AuthHeading title="Welcome back">
            Sign in to manage Ballbandars bookings.
          </AuthHeading>
          <div className="flex flex-col gap-5">
            <TextField
              label="Email"
              type="email"
              name="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={errors.email}
            />
            <TextField
              label="Password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
              action={
                <Link
                  to="/forgot-password"
                  state={{ email }}
                  className="text-ink underline decoration-from-font underline-offset-2"
                >
                  Forgot password?
                </Link>
              }
            />
          </div>
        </div>
        <Button
          type="submit"
          loading={signIn.isPending}
          disabled={lockedUntil !== null}
        >
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
