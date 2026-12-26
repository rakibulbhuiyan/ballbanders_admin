import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, signOut } from '@/api/client';
import { unwrap } from '@/api/errors';
import type { paths } from '@/api/schema';
import arrowIcon from '@/assets/admin/icon-arrow-up-right.svg';
import { PageHeading } from '@/components/app-shell';
import { compactButtonClass } from '@/components/button';
import { ChangePasswordDialog } from '@/components/change-password-dialog';
import { NotificationEmailField } from '@/components/notification-email-field';
import { Pill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';

/** Figma 23a v2. "Change password" opens 23b; the booking notification email is edited in place. */
export function SettingsPage() {
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => unwrap(api.GET('/admin/settings')),
  });
  const [changingPassword, setChangingPassword] = useState(false);

  return (
    // On a phone there is room under the buttons for the bar of an unsaved change.
    <div className="flex flex-col gap-4 max-md:has-[[data-unsaved]]:pb-36">
      <div className="max-md:pb-2">
        <PageHeading title="Settings" wide>
          Your admin account and payment setup.
        </PageHeading>
      </div>
      {settings.data ? (
        <SettingsCards {...settings.data} />
      ) : (
        <div className="rounded-2xl bg-white">
          <QueryMessage query={settings} empty="" />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3 max-md:mt-0 max-md:flex-nowrap max-md:gap-2 max-md:*:flex-1">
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
    </div>
  );
}

type Settings =
  paths['/admin/settings']['get']['responses'][200]['content']['application/json'];

function SettingsCards({ admin_account: account, payments }: Settings) {
  return (
    <>
      <Card
        title="Admin account"
        description="Who signs in and where booking emails go"
      >
        <Row label="Name">{account.name}</Row>
        <Row label="Sign-in email" description="Used to sign in">
          {account.email}
        </Row>
        <Row
          label="Booking notification email"
          description="New requests and payment alerts go here. Can differ from the sign-in email."
          phoneStack="max-md:gap-3"
        >
          <NotificationEmailField
            current={account.notification_email}
            label="Booking notification email"
          />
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
          phoneStack="max-md:gap-4"
        >
          <a
            href={payments.stripe_dashboard_url}
            target="_blank"
            rel="noreferrer"
            className={`${compactButtonClass.soft} max-md:w-full`}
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
    <section
      aria-label={title}
      className="rounded-2xl bg-white p-6 max-md:-mx-3 max-md:px-3 max-md:py-4"
    >
      <h2 className="text-lg leading-6 font-semibold max-md:leading-[22px]">
        {title}
      </h2>
      <p className="mt-0.5 text-[13px] leading-4 text-muted max-md:mt-1 max-md:leading-[18px]">
        {description}
      </p>
      <dl className="mt-6 divide-y divide-line rounded-xl border border-line">
        {children}
      </dl>
    </section>
  );
}

function Row({
  label,
  description,
  phoneStack,
  children,
}: {
  label: string;
  description?: string;
  /** On a phone the value is under the label, across the row: the space between them. */
  phoneStack?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-h-16 items-center justify-between gap-x-4 gap-y-2 px-4 py-3 max-md:px-3 md:flex-wrap',
        phoneStack &&
          `max-md:flex-col max-md:items-stretch max-md:py-4 ${phoneStack}`,
      )}
    >
      <dt className="text-sm leading-[18px] font-semibold max-md:min-w-24 max-md:flex-1 max-md:leading-5">
        {label}
        {description && (
          <span className="mt-0.5 block text-xs leading-4 font-normal text-muted max-md:leading-[15px]">
            {description}
          </span>
        )}
      </dt>
      <dd className="min-w-0 text-sm leading-[18px] font-semibold wrap-anywhere max-md:leading-5">
        {children}
      </dd>
    </div>
  );
}
