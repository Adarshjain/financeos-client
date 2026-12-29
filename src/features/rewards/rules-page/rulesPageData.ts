import { dehydrate,type DehydratedState } from '@tanstack/react-query';

import { rewardsWindowFor } from '@/features/accounts/detail/overview/rewardsWindowModel';
import { type Loaded, loaded, orNull, signInIfPrefetchFailed } from '@/features/shell/loadHelpers';
import { first, type SearchParamsRecord } from '@/features/shell/searchParams';
import { serverApi } from '@/lib/api/server';
import { accountsApi, rewardsApi,tagsApi } from '@/lib/apiClient';
import { fetchCategoryList } from '@/lib/categoryList.server';
import { getQueryClient, keys } from '@/lib/query';
import { accountAnniversaryDate, pickRewardsAccount, rewardEligibleAccounts } from '@/lib/rewards.types';

import { buildUsage, type RulesUsage } from './rulesPageModel';

export interface RulesPageData {
  /** The card whose rules show; empty when the user has no account that can earn. */
  accountId: string;
  state: DehydratedState;
  /** The card's reward-year figures; null when the report could not load. */
  usage: RulesUsage | null;
}

/** `?account=`: the card whose rules show. */
export function parseRulesUrl(params: SearchParamsRecord): { account: string | undefined } {
  return { account: first(params.account) };
}

/**
 * Everything the Earning rules page needs, loaded before the first render: the accounts, tags and category list, the chosen card's
 * rules, caps, milestones and config (hydrated, so nothing loads twice), and its reward-year report for the usage bars.
 * Not ok (with the request reference) when the accounts could not load.
 */
export async function loadRulesPageData(
  requested: string | string[] | undefined,
  today: string
): Promise<Loaded<RulesPageData>> {
  const [accountsResult, categories, categoryList] = await Promise.all([
    loaded(accountsApi.list()),
    tagsApi.list().catch(() => []),
    orNull(fetchCategoryList()),
  ]);
  if (!accountsResult.ok) return accountsResult;
  const accounts = accountsResult.data;
  const account = pickRewardsAccount(rewardEligibleAccounts(accounts), requested);
  const accountId = account?.id ?? '';

  const qc = getQueryClient();
  qc.setQueryData(keys.accounts.list(), accounts);
  qc.setQueryData(keys.tags.list(), categories);
  // Only a list that loaded: the query never goes stale, so a stand-in would stay for the session.
  if (categoryList) qc.setQueryData(keys.categoryList.all, categoryList);
  if (!account) return { ok: true, data: { accountId, state: dehydrate(qc), usage: null } };

  // The card's own reward year (as its rewards page reports it) decides the report's window, so the totals and then the
  // report run as one chain beside the prefetches instead of after them.
  const usageReport = serverApi
    .GET('/api/v1/rewards/totals')
    .then((r) => r.data ?? null, () => null)
    .then((totals) => {
      const mine = totals?.find((t) => t.accountId === accountId);
      const window = mine ? { from: mine.from, to: mine.to } : rewardsWindowFor(accountAnniversaryDate(account), today);
      // The usage strip is optional: a failed report only hides it.
      return rewardsApi.getReport(accountId, window.from, window.to).catch(() => null);
    });
  const [, report] = await Promise.all([
    Promise.all([
      qc.prefetchQuery({ queryKey: keys.rewards.rules(accountId), queryFn: () => rewardsApi.listRules(accountId) }),
      qc.prefetchQuery({ queryKey: keys.rewards.capBuckets(accountId), queryFn: () => rewardsApi.listCapBuckets(accountId) }),
      qc.prefetchQuery({ queryKey: keys.rewards.milestones(accountId), queryFn: () => rewardsApi.listMilestones(accountId) }),
      qc.prefetchQuery({ queryKey: keys.rewards.config(accountId), queryFn: () => rewardsApi.getAccountConfig(accountId) }),
    ]),
    usageReport,
  ]);
  await signInIfPrefetchFailed(qc, keys.rewards.rules(accountId));

  const rules = qc.getQueryData<Awaited<ReturnType<typeof rewardsApi.listRules>>>(keys.rewards.rules(accountId)) ?? [];
  const caps = qc.getQueryData<Awaited<ReturnType<typeof rewardsApi.listCapBuckets>>>(keys.rewards.capBuckets(accountId)) ?? [];
  return { ok: true, data: { accountId, state: dehydrate(qc), usage: report ? buildUsage(report, rules, caps, today) : null } };
}
