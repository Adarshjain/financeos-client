'use client';

// The picker for a `uuid` param that refs one reward rule, milestone or cap: first the card (only cards that have at least
// one), then the object, filtered to that card. A saved value fills both. A saved id that is no longer there stays the
// current value as a disabled "No longer available" option and reports itself, so the form blocks saving until another is
// picked.

import React from 'react';

import { Select, type SelectOption } from '@/components/ds/Select/Select';
import { Text } from '@/components/ds/Text/Text';
import { AccountPicker } from '@/components/organisms/AccountPicker/AccountPicker';
import {
  type RewardObjectItem,
  useAllRewardCapBuckets,
  useAllRewardMilestones,
  useAllRewardRules,
} from '@/features/rewards/queries/useAllRewardObjectsQueries';
import { useAccounts } from '@/lib/query/hooks/useAccounts';
import { AccountType } from '@/lib/types';

import { type RewardObjectRef, UNAVAILABLE_LABEL } from './paramsModel';

interface KindConfig {
  noun: string;
  placeholder: string;
  useAll: () => { data?: readonly RewardObjectItem[]; isSuccess: boolean; isLoading: boolean };
}

const KINDS: Record<RewardObjectRef, KindConfig> = {
  reward_rule: { noun: 'rule', placeholder: 'Choose a rule', useAll: useAllRewardRules },
  reward_milestone: { noun: 'milestone', placeholder: 'Choose a milestone', useAll: useAllRewardMilestones },
  reward_cap_bucket: { noun: 'cap', placeholder: 'Choose a cap', useAll: useAllRewardCapBuckets },
};

export interface RewardObjectFieldProps {
  refKind: RewardObjectRef;
  /** The object's label ("Rule"). */
  label: string;
  /** The picked object's id, or '' when none. */
  value: string;
  onValueChange: (value: string) => void;
  /** Called with whether `value` is a saved id that no longer exists (the form blocks saving). */
  onUnavailableChange?: (unavailable: boolean) => void;
}

export function RewardObjectField({ refKind, label, value, onValueChange, onUnavailableChange }: RewardObjectFieldProps) {
  const copy = KINDS[refKind];
  const accountsQuery = useAccounts();
  const all = copy.useAll();
  const loaded = accountsQuery.isSuccess && all.isSuccess;
  const loading = accountsQuery.isLoading || all.isLoading;

  // Cards are named from every account, closed ones included, so an object saved on a closed card still prefills.
  const objects = React.useMemo(() => all.data ?? [], [all.data]);
  const owners = React.useMemo(() => {
    const ids = new Set(objects.map((o) => o.accountId));
    return (accountsQuery.data ?? []).filter((a) => ids.has(a.id));
  }, [objects, accountsQuery.data]);
  const owner = value ? objects.find((o) => o.id === value)?.accountId : undefined;
  const [pickedCard, setPickedCard] = React.useState('');
  const cardId = pickedCard || owner || '';
  const unavailable = loaded && value !== '' && owner === undefined;

  React.useEffect(() => {
    onUnavailableChange?.(unavailable);
  }, [unavailable, onUnavailableChange]);

  const items = objects.filter((o) => o.accountId === cardId);
  const options: SelectOption[] = [
    ...(unavailable ? [{ value, label: UNAVAILABLE_LABEL, disabled: true }] : []),
    ...items.map((item) => ({ value: item.id, label: item.name })),
  ];
  const empty = loaded && owners.length === 0;

  return (
    <div className="flex flex-col gap-space-4">
      <AccountPicker
        label="Card"
        placeholder="Choose a card"
        loading={loading}
        accounts={owners}
        types={[AccountType.CREDIT_CARD, AccountType.BANK_ACCOUNT]}
        value={cardId || null}
        onValueChange={(id) => {
          setPickedCard(id ?? '');
          if (id !== cardId) onValueChange('');
        }}
      />
      <Select
        label={label}
        placeholder={copy.placeholder}
        disabled={!cardId && !unavailable}
        options={options}
        value={value}
        error={unavailable ? `This ${copy.noun} is no longer available. Choose another to save.` : undefined}
        onValueChange={(v) => onValueChange((v as string) ?? '')}
      />
      {empty ? (
        <Text variant="caption" tone="ink-3" as="p">
          {`No ${copy.noun}s to choose from.`}
        </Text>
      ) : null}
    </div>
  );
}
