'use client';

// The pieces the four reward tracker bodies share: the status notes, the loading/error frame and the days-left line.

import React from 'react';

import { Text } from '@/components/ds/Text/Text';
import { BuiltinError, BuiltinNote } from '@/features/dashboards/builtins/BuiltinParts';
import { getErrorMessage } from '@/lib/api/errorMessage';
import { formatDate } from '@/lib/format';
import type { TrackerStatus } from '@/lib/rewardTrackers.types';

import { endsText, fallbackText } from './trackerModel';

export type TrackerNoun = 'rule' | 'milestone' | 'cap';

/** The note a tracker that is not OK shows instead of figures. */
export function statusNote(noun: TrackerNoun, status: TrackerStatus, date?: string | null): string {
  const date2 = date ? formatDate(date, 'list') : '';
  if (status === 'GONE') return `This ${noun} no longer exists.`;
  if (status === 'ENDED') return noun === 'rule' ? `This rule ended on ${date2}.` : `This ${noun} has ended.`;
  return noun === 'rule' ? `This rule starts on ${date2}.` : `This ${noun} has not started.`;
}

/** The widget's error state, with Retry. */
export function TrackerError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <BuiltinError message={getErrorMessage(error, "Couldn't load the reward tracker.")} action={{ label: 'Retry', onSelect: onRetry }} />;
}

/** The "Ends 30 Nov · 12 days left" line. */
export function EndsLine({ windowEnd, daysLeft }: { windowEnd?: string | null; daysLeft?: number | null }) {
  const text = endsText(windowEnd, daysLeft);
  return text ? (
    <Text variant="caption" tone="ink-3" as="div" data-testid="tracker-ends">
      {text}
    </Text>
  ) : null;
}

/** The note for a window that fell back to the calendar month / year. */
export function FallbackNote({ fallback }: { fallback?: string | null }) {
  const text = fallbackText(fallback);
  return text ? <BuiltinNote data-testid="tracker-fallback">{text}</BuiltinNote> : null;
}
