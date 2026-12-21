import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { parseMoney } from '@/lib/format';
import { api } from './client';
import { unwrap } from './errors';
import type { paths } from './schema';

export type Pricing =
  paths['/admin/pricing']['get']['responses'][200]['content']['application/json'];
/** The whole screen as edited. */
export type PricingDraft =
  paths['/admin/pricing/publish']['post']['requestBody']['content']['application/json'];
export type PricingCheck =
  paths['/admin/pricing/check']['post']['responses'][200]['content']['application/json'];

/** What the admin typed or switched, by its path in the body: "deposits.team_coverage_cents". */
export type PricingEdits = Record<string, string | boolean>;

const publishedKey = ['pricing', 'published'] as const;
export const pricingCheckKey = ['pricing', 'check'] as const;

export const pricingQueries = {
  /** The live prices and rules. */
  published: () =>
    queryOptions({
      queryKey: publishedKey,
      queryFn: () => unwrap(api.GET('/admin/pricing')),
    }),
  /** What changed and what needs fixing. Saves nothing. */
  check: (draft: PricingDraft | null) =>
    queryOptions({
      queryKey: [...pricingCheckKey, draft],
      queryFn: ({ signal }) =>
        unwrap(api.POST('/admin/pricing/check', { body: draft!, signal })),
      enabled: draft !== null,
      // The bar and the red fields stay until the new answer is there.
      placeholderData: keepPreviousData,
    }),
};

/** Answers with the toast message and the new screen. */
export const publishPricing = (body: PricingDraft) =>
  unwrap(api.POST('/admin/pricing/publish', { body }));

type Tree = { [key: string]: Tree | number | boolean };

/** The published value of a field. */
export const publishedValue = (pricing: Pricing, path: string) =>
  path
    .split('.')
    .reduce<Tree | number | boolean>(
      (value, key) => (value as Tree)[key]!,
      pricing as unknown as Tree,
    ) as number | boolean;

/**
 * The published prices with the edits in them. Something that is not a number is sent as one that
 * is too low, so the API answers with "Min $1" beside the field.
 */
export function toDraft(pricing: Pricing, edits: PricingEdits): PricingDraft {
  const { individual_services, team_and_add_ons, deposits, conflict_check } =
    pricing;
  // Without the 1 player rate: it is the Player Highlights price.
  const { two_players_cents, three_players_cents, four_plus_players_cents } =
    pricing.group_rates;
  const draft = structuredClone({
    base_version: pricing.version,
    individual_services,
    group_rates: {
      two_players_cents,
      three_players_cents,
      four_plus_players_cents,
    },
    team_and_add_ons,
    deposits,
    conflict_check,
  });
  for (const [path, value] of Object.entries(edits)) {
    const keys = path.split('.');
    const last = keys.pop()!;
    const parent = keys.reduce<Tree>(
      (tree, key) => tree[key] as Tree,
      draft as unknown as Tree,
    );
    if (typeof value === 'boolean') parent[last] = value;
    else if (last.endsWith('_cents')) parent[last] = parseMoney(value) ?? 0;
    else parent[last] = value === '' ? -1 : Number(value);
  }
  return draft;
}
