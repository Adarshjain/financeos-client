import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { StepList, type StepListStep } from './StepList';

const steps: StepListStep[] = [
  { id: 'a', label: 'Read the file', meta: '0.4s', state: 'done', detail: 'Two sheets', code: 'select 1' },
  { id: 'b', label: 'Run the query', state: 'running' },
  { id: 'c', label: 'Draw the chart', state: 'failed' },
];

describe('StepList', () => {
  it('live: renders labels with state styling and meta, no container or code', () => {
    const { container } = render(<StepList variant="live" steps={steps} />);
    expect(screen.getByText('Read the file')).toHaveClass('text-ink-2');
    expect(screen.getByText('Run the query')).toHaveClass('text-body-strong', 'text-ink');
    expect(screen.getByText('Draw the chart')).toHaveClass('text-danger');
    expect(screen.getByText('0.4s')).toHaveClass('text-ink-faint');
    expect(container.firstChild).not.toHaveClass('border');
    expect(screen.queryByText('Show details')).toBeNull();
    expect(screen.queryByText('Two sheets')).toBeNull();
  });

  it('renders the icon for each state', () => {
    const { container } = render(<StepList variant="live" steps={steps} />);
    expect(container.querySelectorAll('svg')).toHaveLength(3);
    expect(container.querySelector('svg.animate-spin')).not.toBeNull();
    expect(container.querySelector('svg.text-danger')).not.toBeNull();
  });

  it('card: bordered surface with detail and a code toggle', () => {
    const { container } = render(<StepList variant="card" steps={steps} />);
    expect(container.firstChild).toHaveClass('border', 'divide-line-soft', 'bg-surface');
    expect(screen.getByText('Two sheets')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText('select 1')).toBeNull();
  });

  it('card: toggles the code open and closed with custom labels', () => {
    render(
      <StepList variant="card" steps={steps} showCodeLabel="Show SQL" hideCodeLabel="Hide SQL" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show SQL' }));
    expect(screen.getByText('select 1')).toHaveClass('font-mono', 'bg-sunken');
    fireEvent.click(screen.getByRole('button', { name: 'Hide SQL' }));
    expect(screen.queryByText('select 1')).toBeNull();
  });

  it('card: controlled openIds reports changes and does not change itself', () => {
    const onOpenIdsChange = vi.fn();
    render(
      <StepList variant="card" steps={steps} openIds={[]} onOpenIdsChange={onOpenIdsChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(onOpenIdsChange).toHaveBeenCalledWith(['a']);
    expect(screen.queryByText('select 1')).toBeNull();
  });

  it('card: defaultOpenIds starts open', () => {
    render(<StepList variant="card" steps={steps} defaultOpenIds={['a']} />);
    expect(screen.getByText('select 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide details' })).toBeInTheDocument();
  });
  describe('result', () => {
    const withResult: StepListStep[] = [
      { id: 'a', label: 'Run the query', state: 'done', code: 'select 1', result: <span>Swiggy 1,200</span> },
      { id: 'b', label: 'Total', state: 'done', result: <span>5,000</span> },
      { id: 'c', label: 'Plain', state: 'done' },
    ];

    it('card: shows and hides the result behind its own toggle', () => {
      render(<StepList variant="card" steps={withResult} showResultLabel="See rows" hideResultLabel="Close rows" />);
      expect(screen.queryByText('Swiggy 1,200')).toBeNull();
      fireEvent.click(screen.getAllByRole('button', { name: 'See rows' })[0]);
      expect(screen.getByText('Swiggy 1,200')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Close rows' }));
      expect(screen.queryByText('Swiggy 1,200')).toBeNull();
    });

    it('card: defaults to Show result / Hide result', () => {
      render(<StepList variant="card" steps={withResult} />);
      fireEvent.click(screen.getAllByRole('button', { name: 'Show result' })[0]);
      expect(screen.getByRole('button', { name: 'Hide result' })).toBeInTheDocument();
    });

    it('card: the result and code toggles are independent', () => {
      render(<StepList variant="card" steps={withResult} />);
      fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
      expect(screen.getByText('select 1')).toBeInTheDocument();
      expect(screen.queryByText('Swiggy 1,200')).toBeNull();
      fireEvent.click(screen.getAllByRole('button', { name: 'Show result' })[0]);
      expect(screen.getByText('select 1')).toBeInTheDocument();
      expect(screen.getByText('Swiggy 1,200')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
      expect(screen.queryByText('select 1')).toBeNull();
      expect(screen.getByText('Swiggy 1,200')).toBeInTheDocument();
    });

    it('card: controlled openResultIds reports changes and does not change itself', () => {
      const onOpenResultIdsChange = vi.fn();
      render(<StepList variant="card" steps={withResult} openResultIds={[]} onOpenResultIdsChange={onOpenResultIdsChange} />);
      fireEvent.click(screen.getAllByRole('button', { name: 'Show result' })[1]);
      expect(onOpenResultIdsChange).toHaveBeenCalledWith(['b']);
      expect(screen.queryByText('5,000')).toBeNull();
    });

    it('card: defaultOpenResultIds starts open', () => {
      render(<StepList variant="card" steps={withResult} defaultOpenResultIds={['b']} />);
      expect(screen.getByText('5,000')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Hide result' })).toBeInTheDocument();
    });

    it('card: the open result scrolls sideways inside the card', () => {
      render(<StepList variant="card" steps={withResult} defaultOpenResultIds={['b']} />);
      expect(screen.getByText('5,000').parentElement).toHaveClass('min-w-0', 'overflow-x-auto');
    });

    it('card: a step without a result has no result toggle', () => {
      render(<StepList variant="card" steps={[withResult[2]]} />);
      expect(screen.queryByRole('button')).toBeNull();
    });

    it('live: renders no result toggle or result', () => {
      render(<StepList variant="live" steps={withResult} defaultOpenResultIds={['a']} />);
      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.queryByText('Swiggy 1,200')).toBeNull();
    });
  });
});
