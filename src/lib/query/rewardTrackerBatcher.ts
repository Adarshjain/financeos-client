// One request for every reward tracker widget that mounts in the same tick: callers queue an item, the batcher
// sends what was queued once the tick ends and hands each caller its own item of the answer.

import { unwrapAction } from '@/lib/actionResult';
import { loadRewardTrackers } from '@/lib/query/actions/rewardTrackerActions';
import {
  MAX_TRACKER_ITEMS,
  type RewardTrackersRequest,
  type RewardTrackersResponse,
  type TrackerItem,
  type TrackerResultByKind,
} from '@/lib/rewardTrackers.types';

type Send = (request: RewardTrackersRequest) => Promise<RewardTrackersResponse>;

interface Waiter {
  resolve: (value: never) => void;
  reject: (error: unknown) => void;
}

interface Pending {
  item: TrackerItem;
  waiters: Waiter[];
}

/** The identity of an item inside a batch: the same item asked twice is sent once. */
function itemKey(item: TrackerItem): string {
  return item.kind === 'total' ? `total:${item.period}:${item.accountId ?? ''}` : `${item.kind}:${item.id}`;
}

/** The request for a set of items, and where each came back (kind and position in that kind's list). */
function buildRequest(items: readonly TrackerItem[]): RewardTrackersRequest {
  const request: RewardTrackersRequest = {};
  for (const item of items) {
    if (item.kind === 'rule') (request.ruleIds ??= []).push(item.id);
    else if (item.kind === 'milestone') (request.milestoneIds ??= []).push(item.id);
    else if (item.kind === 'cap') (request.capBucketIds ??= []).push(item.id);
    else (request.totals ??= []).push({ period: item.period, ...(item.accountId ? { accountId: item.accountId } : {}) });
  }
  return request;
}

function pick(response: RewardTrackersResponse, item: TrackerItem, index: number): unknown {
  const list = { rule: response.rules, milestone: response.milestones, cap: response.caps, total: response.totals }[item.kind];
  return list?.[index];
}

export function createTrackerBatcher(send: Send) {
  let queue = new Map<string, Pending>();
  let scheduled = false;

  async function flush() {
    const batch = [...queue.values()];
    queue = new Map();
    scheduled = false;
    for (let start = 0; start < batch.length; start += MAX_TRACKER_ITEMS) {
      void sendChunk(batch.slice(start, start + MAX_TRACKER_ITEMS));
    }
  }

  async function sendChunk(chunk: Pending[]) {
    // Positions follow request order inside each kind.
    const counts = { rule: 0, milestone: 0, cap: 0, total: 0 };
    const positions = chunk.map((p) => counts[p.item.kind]++);
    try {
      const response = await send(buildRequest(chunk.map((p) => p.item)));
      chunk.forEach((p, i) => {
        const value = pick(response, p.item, positions[i]);
        if (value === undefined) {
          const error = new Error('The tracker is missing from the answer.');
          for (const w of p.waiters) w.reject(error);
        } else {
          for (const w of p.waiters) w.resolve(value as never);
        }
      });
    } catch (error) {
      for (const p of chunk) for (const w of p.waiters) w.reject(error);
    }
  }

  /** Queues `item` for this tick's request; resolves with its own tracker, rejects when the request fails. */
  function load<K extends TrackerItem['kind']>(item: Extract<TrackerItem, { kind: K }>): Promise<TrackerResultByKind[K]> {
    return new Promise<TrackerResultByKind[K]>((resolve, reject) => {
      const key = itemKey(item);
      const waiter: Waiter = { resolve: resolve as (v: never) => void, reject };
      const existing = queue.get(key);
      if (existing) existing.waiters.push(waiter);
      else queue.set(key, { item, waiters: [waiter] });
      if (!scheduled) {
        scheduled = true;
        setTimeout(() => void flush(), 0);
      }
    });
  }

  return { load };
}

const shared = createTrackerBatcher((request) => unwrapAction(loadRewardTrackers(request)));

/** The app's batcher: every reward tracker widget reads through it. */
export const loadRewardTracker = shared.load;
