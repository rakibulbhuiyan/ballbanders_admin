import { PageHeading } from '@/components/app-shell';

/** Holds the place of a screen the menus already link to. Replace its route when it is built. */
export function NotBuiltPage({ name }: { name: string }) {
  return <PageHeading title={name}>This screen is not built yet.</PageHeading>;
}
