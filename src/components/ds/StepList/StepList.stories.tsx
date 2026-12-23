import type { Meta, StoryObj } from '@storybook/react';
import { fn } from 'storybook/test';

import { createDataTableColumnHelper, DataTable, StepList, Text } from '@/components/ds';

const col = createDataTableColumnHelper<{ id: string; merchant: string; amount: string }>();
const resultColumns = [
  col.display({ id: 'merchant', header: 'Merchant', meta: { size: 'fill', phone: 'main' }, cell: ({ row }) => <Text variant="body-strong">{row.original.merchant}</Text> }),
  col.display({ id: 'amount', header: 'Amount', meta: { size: 'md', align: 'end', phone: 'amount' }, cell: ({ row }) => <Text variant="body">{row.original.amount}</Text> }),
];

const steps = [
  { id: 'read', label: 'Read the file', meta: '0.4s', state: 'done' as const },
  { id: 'query', label: 'Run the query', meta: '1.2s', state: 'done' as const },
  { id: 'chart', label: 'Draw the chart', state: 'running' as const },
];

const cardSteps = [
  {
    id: 'read',
    label: 'Read the file',
    meta: '0.4s',
    detail: 'Two sheets, 1,204 rows',
    state: 'done' as const,
    code: 'SELECT category, SUM(amount)\nFROM rows\nGROUP BY category',
  },
  {
    id: 'query',
    label: 'Run the query',
    meta: '1.2s',
    detail: '3 rows returned',
    state: 'done' as const,
    code: 'SELECT merchant, SUM(amount)\nFROM transactions\nGROUP BY merchant',
    result: (
      <DataTable
        size="sm"
        getRowId={(r: { id: string }) => r.id}
        columns={resultColumns}
        data={[
          { id: '1', merchant: 'Swiggy', amount: '5,000' },
          { id: '2', merchant: 'Amazon', amount: '12,000' },
          { id: '3', merchant: 'Uber', amount: '2,500' },
        ]}
      />
    ),
  },
  { id: 'chart', label: 'Draw the chart', detail: 'Could not plot the result', state: 'failed' as const },
];

const meta: Meta<typeof StepList> = {
  title: 'DS/Feedback/StepList',
  component: StepList,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: 'The progress steps of a running or finished task.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-md w-full">
        <Story />
      </div>
    ),
  ],
  argTypes: {
    variant: { control: 'select', options: ['live', 'card'] },
    showCodeLabel: { control: 'text' },
    hideCodeLabel: { control: 'text' },
    showResultLabel: { control: 'text' },
    hideResultLabel: { control: 'text' },
  },
  args: { onOpenIdsChange: fn(), onOpenResultIdsChange: fn() },
};

export default meta;
type Story = StoryObj<typeof StepList>;

export const Live: Story = { args: { variant: 'live', steps } };

export const LiveFailed: Story = {
  args: {
    variant: 'live',
    steps: [...steps.slice(0, 2), { id: 'chart', label: 'Draw the chart', state: 'failed' }],
  },
};

export const Card: Story = { args: { variant: 'card', steps: cardSteps } };

export const CardCodeOpen: Story = {
  args: { variant: 'card', steps: cardSteps, defaultOpenIds: ['read'] },
};

export const CardResultOpen: Story = {
  args: { variant: 'card', steps: cardSteps, defaultOpenIds: ['query'], defaultOpenResultIds: ['query'] },
};
