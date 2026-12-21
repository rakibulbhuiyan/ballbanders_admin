import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, signOut } from '@/api/client';
import { unwrap } from '@/api/errors';
import type { paths } from '@/api/schema';
import arrowIcon from '@/assets/admin/icon-arrow-up-right.svg';
import { PageHeading } from '@/components/app-shell';
import { compactButtonClass } from '@/components/button';
import { ChangePasswordDialog } from '@/components/change-password-dialog';
import { NotificationEmailDialog } from '@/components/notification-email-dialog';
import { Pill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';

/** Figma 23a. "Change password" opens 23b; the notification email's Change has no Figma screen. */
export function SettingsPage() {
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => unwrap(api.GET('/admin/settings')),
  });
  const [changingPassword, setChangingPassword] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="Settings">
        Your admin account and payment setup.
      </PageHeading>
      {settings.data ? (
        <SettingsCards
          {...settings.data}
          onChangeEmail={() => setChangingEmail(true)}
        />
      ) : (
        <div className="rounded-2xl bg-white">
          <QueryMessage query={settings} empty="" />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setChangingPassword(true)}
          className={compactButtonClass.largeOutline}
        >
          Change password
        </button>
        <button
          type="button"
          onClick={() => void signOut()}
          className={compactButtonClass.largeDark}
        >
          Sign out
        </button>
      </div>
      {changingPassword && (
        <ChangePasswordDialog
          email={settings.data?.admin_account.email}
          onClose={() => setChangingPassword(false)}
        />
      )}
      {changingEmail && settings.data && (
        <NotificationEmailDialog
          current={settings.data.admin_account.notification_email}
          onClose={() => setChangingEmail(false)}
        />
      )}
    </div>
  );
}

type Settings =
  paths['/admin/settings']['get']['responses'][200]['content']['application/json'];

function SettingsCards({
  admin_account: account,
  payments,
  onChangeEmail,
}: Settings & { onChangeEmail: () => void }) {
  return (
    <>
      <Card
        title="Admin account"
        description="Who signs in and where booking emails go"
      >
        <Row label="Name">{account.name}</Row>
        <Row label="Email" description="Used to sign in">
          {account.email}
        </Row>
        <Row
          label="Notification email"
          description="Booking notifications go here"
        >
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {account.notification_email}
            <button
              type="button"
              onClick={onChangeEmail}
              aria-label="Change notification email"
              className={compactButtonClass.soft}
            >
              Change
            </button>
          </span>
        </Row>
      </Card>
      <Card
        title="Payments"
        description="Deposits and balances are paid through Stripe"
      >
        <Row label="Stripe" description="Customer deposits and payment links">
          {payments.stripe_status === 'connected' ? (
            <Pill tone="green">Connected</Pill>
          ) : (
            <Pill tone="yellow">Not connected</Pill>
          )}
        </Row>
        <Row
          label="Payouts"
          description={`Stripe pays out to your ${payments.payout_bank} account`}
        >
          {payments.payout_bank}
        </Row>
        <Row
          label="Stripe dashboard"
          description="Refunds, invoices and payout history"
        >
          <a
            href={payments.stripe_dashboard_url}
            target="_blank"
            rel="noreferrer"
            className={compactButtonClass.soft}
          >
            Open Stripe dashboard
            <img
              src={arrowIcon}
              alt=""
              width={8}
              height={8}
              className="mr-[3px] ml-1.5"
            />
          </a>
        </Row>
      </Card>
    </>
  );
}

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="rounded-2xl bg-white p-4 sm:p-6">
      <h2 className="text-lg leading-6 font-semibold">{title}</h2>
      <p className="mt-0.5 text-[13px] leading-4 text-muted">{description}</p>
      <dl className="mt-6 divide-y divide-line rounded-xl border border-line">
        {children}
      </dl>
    </section>
  );
}

function Row({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <dt className="text-sm leading-[18px] font-semibold">
        {label}
        {description && (
          <span className="mt-0.5 block text-xs leading-4 font-normal text-muted">
            {description}
          </span>
        )}
      </dt>
      <dd className="min-w-0 text-sm leading-[18px] font-semibold wrap-anywhere">
        {children}
      </dd>
    </div>
  );
}
