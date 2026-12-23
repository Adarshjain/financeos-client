import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => vi.fn());
vi.mock('./chatNotifications', () => ({ notifyChatComplete: notify }));
const flowMock = vi.hoisted(() => {
  const ends: Array<{ name: string; outcome: string; context?: Record<string, string> }> = [];
  const start = vi.fn((name: string) => ({
    end: (outcome: string, context?: Record<string, string>) => {
      ends.push({ name, outcome, context });
    },
  }));
  return { ends, start };
});
vi.mock('@/lib/observability/flow', () => ({ startFlow: flowMock.start }));
vi.mock('@/lib/browserNotifications', () => ({ ensureNotificationPermission: vi.fn() }));

import type { Conversation } from './conversation.types';
import { CHAT_BUSY_MESSAGE, CHAT_FAILED_MESSAGE, useConversation } from './useConversation';

const enc = new TextEncoder();
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function streamOf(chunks: string[]): Response {
  return new Response(
    new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(enc.encode(x)));
        c.close();
      },
    }),
    { status: 200 },
  );
}

/** A stream the test feeds by hand; aborting the request errors the reader like a real fetch. */
function openStream(signal: AbortSignal) {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  signal.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')));
  return { res: new Response(body, { status: 200 }), push: (t: string) => controller.enqueue(enc.encode(t)) };
}

const fetchMock = vi.fn();
const lastBody = () => JSON.parse(fetchMock.mock.calls.at(-1)![1].body);

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  notify.mockClear();
  flowMock.ends.length = 0;
  flowMock.start.mockClear();
  vi.unstubAllGlobals();
});

const happy = [
  sse('conversation', { id: 'c1' }),
  sse('status', { status: 'Reading transactions' }),
  sse('trace', { action: 'run_sql', label: 'Checked spend', summary: 's', rowCount: 3, success: true }),
  sse('final', { answer: 'Rs 100', messageId: 'm2', conversationId: 'c1', durationMs: 1200, blocks: { followUps: ['More?'] } }),
  sse('title', { conversationId: 'c1', title: 'Spend' }),
];

describe('useConversation', () => {
  it('starts a new conversation and maps every event into state', async () => {
    fetchMock.mockResolvedValue(streamOf(happy));
    const onConversationCreated = vi.fn();
    const onTitle = vi.fn();
    const { result } = renderHook(() => useConversation({ onConversationCreated, onTitle }));

    await act(() => result.current.send('  How much did I spend? '));

    expect(lastBody()).toEqual({ messages: [{ role: 'user', content: 'How much did I spend?' }], newConversation: true });
    expect(onConversationCreated).toHaveBeenCalledWith('c1');
    expect(onTitle).toHaveBeenCalledWith('Spend');
    expect(result.current.conversationId).toBe('c1');
    expect(result.current.title).toBe('Spend');
    expect(result.current.busy).toBe(false);
    expect(result.current.records[0]).toMatchObject({ kind: 'user', text: 'How much did I spend?' });
    expect(result.current.records[1]).toMatchObject({
      kind: 'assistant',
      status: 'COMPLETE',
      answer: 'Rs 100',
      messageId: 'm2',
      durationMs: 1200,
      blocks: { followUps: ['More?'] },
    });
    expect((result.current.records[1] as { steps: unknown[] }).steps).toHaveLength(1);
    expect(notify).toHaveBeenCalledWith({ answer: 'Rs 100', clarify: undefined });
  });

  it('shows live steps and status while running', async () => {
    let live!: ReturnType<typeof openStream>;
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      live = openStream(init.signal as AbortSignal);
      return live.res;
    });
    const { result } = renderHook(() => useConversation());
    act(() => void result.current.send('q'));
    await waitFor(() => expect(live).toBeDefined());
    expect(result.current.busy).toBe(true);
    await act(async () => {
      live.push(sse('status', { status: 'Working' }) + sse('trace', { action: 'calc', summary: 'x', success: true }));
    });
    await waitFor(() =>
      expect(result.current.records[1]).toMatchObject({ status: 'running', statusText: 'Working', steps: [{ action: 'calc' }] }),
    );
  });

  describe('a streamed step result', () => {
    const stepsAfter = async (trace: unknown) => {
      fetchMock.mockResolvedValueOnce(streamOf([sse('conversation', { id: 'c1' }), sse('trace', trace), sse('final', { answer: 'ok', messageId: 'm2' })]));
      const { result } = renderHook(() => useConversation());
      await act(() => result.current.send('q'));
      expect(result.current.busy).toBe(false);
      return (result.current.records[1] as unknown as { steps: Array<Record<string, unknown> | null> }).steps;
    };
    const base = { action: 'run_sql', summary: 's', success: true };

    it('keeps a well-formed result', async () => {
      const result = { columns: ['a'], rows: [['1']], totalRows: 1, truncated: false };
      expect((await stepsAfter({ ...base, result }))[0]).toMatchObject({ result });
    });

    it.each([
      ['a cell that is an object', { columns: ['a'], rows: [[{}]] }],
      ['a cell that is a number', { columns: ['a'], rows: [[1]] }],
      ['a column name that is a number', { columns: [1], rows: [['x']] }],
    ])('drops the result but keeps the step for %s', async (_name, result) => {
      const step = (await stepsAfter({ ...base, result }))[0];
      expect(step).toMatchObject({ action: 'run_sql' });
      expect(step).not.toHaveProperty('result');
    });

    it.each([
      ['a missing totalRows', { columns: ['a'], rows: [['1']], truncated: false }],
      ['a non-numeric totalRows', { columns: ['a'], rows: [['1']], totalRows: 'x', truncated: false }],
      ['a non-boolean truncated', { columns: ['a'], rows: [['1']], totalRows: 1, truncated: 'no' }],
    ])('drops the result but keeps the step for %s', async (_name, result) => {
      const step = (await stepsAfter({ ...base, result }))[0];
      expect(step).toMatchObject({ action: 'run_sql' });
      expect(step).not.toHaveProperty('result');
    });

    it('treats a null result as no result', async () => {
      const step = (await stepsAfter({ ...base, result: null }))[0];
      expect(step).toMatchObject({ action: 'run_sql' });
      expect(step).not.toHaveProperty('result');
    });

    it('does not throw on a trace with no payload', async () => {
      expect(await stepsAfter(null)).toEqual([null]);
    });
  });

  it('sends follow-ups with the conversation id and treats clarify answers as plain sends', async () => {
    fetchMock.mockResolvedValueOnce(
      streamOf([sse('conversation', { id: 'c1' }), sse('final', { clarify: 'Which bank?', clarifyOptions: ['HDFC'], messageId: 'm2' })]),
    );
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('balance?'));
    expect(result.current.records[1]).toMatchObject({ clarify: 'Which bank?', clarifyOptions: ['HDFC'] });
    expect(notify).toHaveBeenCalledWith({ answer: undefined, clarify: 'Which bank?' });

    fetchMock.mockResolvedValueOnce(streamOf([sse('final', { answer: 'ok', messageId: 'm4' })]));
    await act(() => result.current.send('HDFC'));
    expect(lastBody()).toEqual({ messages: [{ role: 'user', content: 'HDFC' }], conversationId: 'c1' });
    expect(result.current.records).toHaveLength(4);
  });

  it('ignores blank questions and sends while an answer is running', async () => {
    let live!: ReturnType<typeof openStream>;
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      live = openStream(init.signal as AbortSignal);
      return live.res;
    });
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('   '));
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => void result.current.send('first'));
    await waitFor(() => expect(live).toBeDefined());
    await act(() => result.current.send('second'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stop aborts the request and marks the running answer STOPPED, keeping its steps', async () => {
    let live!: ReturnType<typeof openStream>;
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      live = openStream(init.signal as AbortSignal);
      return live.res;
    });
    const { result } = renderHook(() => useConversation());
    act(() => void result.current.send('q'));
    await waitFor(() => expect(live).toBeDefined());
    await act(async () => live.push(sse('trace', { action: 'run_sql', summary: 's', success: true })));
    await waitFor(() => expect((result.current.records[1] as { steps: unknown[] }).steps).toHaveLength(1));

    await act(async () => result.current.stop());
    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(result.current.records[1]).toMatchObject({ status: 'STOPPED' });
    expect((result.current.records[1] as { steps: unknown[] }).steps).toHaveLength(1);
    expect(notify).not.toHaveBeenCalled();
  });

  it('retry re-runs the last question and replaces the last assistant record', async () => {
    fetchMock.mockResolvedValueOnce(streamOf([sse('conversation', { id: 'c1' }), sse('error', { code: 'X', message: 'boom', messageId: 'm2' })]));
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('q'));
    expect(result.current.records[1]).toMatchObject({ status: 'FAILED', error: 'boom', messageId: 'm2' });

    fetchMock.mockResolvedValueOnce(streamOf([sse('final', { answer: 'fixed', messageId: 'm3' })]));
    await act(() => result.current.retry());
    expect(lastBody()).toEqual({ conversationId: 'c1', retry: true, messages: [] });
    expect(result.current.records).toHaveLength(2);
    expect(result.current.records[1]).toMatchObject({ status: 'COMPLETE', answer: 'fixed', messageId: 'm3' });
  });

  it('does nothing on retry without a conversation', async () => {
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.retry());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retry of a first question that never reached the server asks it again as a new chat', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'CHAT_BUSY' }), { status: 429 }));
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('first question'));
    expect(result.current.records[1]).toMatchObject({ status: 'FAILED' });

    fetchMock.mockResolvedValueOnce(streamOf(happy));
    await act(() => result.current.retry());
    expect(lastBody()).toEqual({ messages: [{ role: 'user', content: 'first question' }], newConversation: true });
    expect(result.current.records).toHaveLength(2);
    expect(result.current.records[1]).toMatchObject({ status: 'COMPLETE', answer: 'Rs 100' });
  });

  it('stamps a question with the time it was sent, and a stored one with its stored time', async () => {
    fetchMock.mockResolvedValue(streamOf(happy));
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('q'));
    expect((result.current.records[0] as { createdAt?: string }).createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const stored = renderHook(() =>
      useConversation({
        initial: {
          id: 'c9',
          title: 't',
          createdAt: '2026-10-26T08:35:00Z',
          updatedAt: '2026-10-26T08:35:00Z',
          messages: [{ id: 'u1', role: 'USER', createdAt: '2026-10-26T08:35:00Z', text: 'hi', draftResult: null }],
        },
      }),
    );
    expect(stored.result.current.records[0]).toMatchObject({ kind: 'user', createdAt: '2026-10-26T08:35:00Z' });
  });

  it('Retry after a failure before the server stored the question re-sends it, with no retry flag', async () => {
    fetchMock.mockResolvedValueOnce(streamOf(happy));
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('Q1'));
    expect(result.current.records[1]).toMatchObject({ status: 'COMPLETE', stored: true });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'CHAT_BUSY' }), { status: 429 }));
    await act(() => result.current.send('Q2'));
    expect(result.current.records[3]).toMatchObject({ status: 'FAILED', error: CHAT_BUSY_MESSAGE });
    expect(result.current.records[3]).not.toMatchObject({ stored: true });

    fetchMock.mockResolvedValueOnce(streamOf([sse('final', { answer: 'A2', messageId: 'm9' })]));
    await act(() => result.current.retry());
    expect(lastBody()).toEqual({ messages: [{ role: 'user', content: 'Q2' }], conversationId: 'c1' });
    expect(lastBody().retry).toBeUndefined();
    expect(result.current.records.map((r) => (r.kind === 'user' ? r.text : (r as { answer?: string }).answer))).toEqual(['Q1', 'Rs 100', 'Q2', 'A2']);
  });

  it('marks an answer stored once any event arrives, so a stream that fails after that retries with the flag', async () => {
    fetchMock.mockResolvedValueOnce(streamOf([sse('status', { status: 'Working' })]));
    const { result } = renderHook(() => useConversation({ initial: { id: 'c1', title: null, createdAt: '', updatedAt: '', messages: [] } }));
    await act(() => result.current.send('Q'));
    expect(result.current.records[1]).toMatchObject({ status: 'FAILED', stored: true });
    fetchMock.mockResolvedValueOnce(streamOf([sse('final', { answer: 'ok', messageId: 'm3' })]));
    await act(() => result.current.retry());
    expect(lastBody()).toEqual({ conversationId: 'c1', retry: true, messages: [] });
  });

  it('send says whether it sent, and a count callback fires only for a chat that exists', async () => {
    fetchMock.mockImplementation(async () => streamOf(happy));
    const onQuestionSent = vi.fn();
    const { result } = renderHook(() => useConversation({ onQuestionSent }));
    let sent: boolean | undefined;
    await act(async () => {
      sent = await result.current.send('   ');
    });
    expect(sent).toBe(false);
    await act(async () => {
      sent = await result.current.send('first');
    });
    expect(sent).toBe(true);
    expect(onQuestionSent).not.toHaveBeenCalled(); // the first question's count comes with the new chat
    await act(() => result.current.send('second'));
    expect(onQuestionSent).toHaveBeenCalledTimes(1);
  });

  it('a stop after the conversation event keeps its id, so the next question joins that chat', async () => {
    let live!: ReturnType<typeof openStream>;
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      live = openStream(init.signal as AbortSignal);
      return live.res;
    });
    const { result } = renderHook(() => useConversation());
    act(() => void result.current.send('first'));
    await waitFor(() => expect(live).toBeDefined());
    await act(async () => live.push(sse('conversation', { id: 'c7' })));
    await waitFor(() => expect(result.current.conversationId).toBe('c7'));
    await act(async () => result.current.stop());
    await waitFor(() => expect(result.current.busy).toBe(false));

    fetchMock.mockImplementation(async () => streamOf([sse('final', { answer: 'ok', messageId: 'm2' })]));
    await act(() => result.current.send('second'));
    expect(lastBody()).toEqual({ messages: [{ role: 'user', content: 'second' }], conversationId: 'c7' });
  });

  it('cuts the stream when the screen goes, and tells nobody about a chat created after that', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let live!: ReturnType<typeof openStream>;
      let signal!: AbortSignal;
      fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
        signal = init.signal as AbortSignal;
        live = openStream(signal);
        return live.res;
      });
      const onConversationCreated = vi.fn();
      const { result, unmount } = renderHook(() => useConversation({ onConversationCreated }));
      act(() => void result.current.send('q'));
      await waitFor(() => expect(live).toBeDefined());
      unmount();
      await vi.advanceTimersByTimeAsync(5);
      expect(signal.aborted).toBe(true);
      expect(onConversationCreated).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps streaming through a StrictMode remount', async () => {
    const { StrictMode } = await import('react');
    let signal!: AbortSignal;
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      signal = init.signal as AbortSignal;
      return streamOf(happy);
    });
    const { result } = renderHook(() => useConversation(), { wrapper: StrictMode });
    await act(() => result.current.send('q'));
    await new Promise((r) => setTimeout(r, 10));
    expect(signal.aborted).toBe(false);
    expect(result.current.records[1]).toMatchObject({ status: 'COMPLETE' });
  });

  it('maps CHAT_BUSY to its copy', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: 'CHAT_BUSY', message: 'x' }), { status: 429 }));
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('q'));
    expect(result.current.records[1]).toMatchObject({ status: 'FAILED', error: CHAT_BUSY_MESSAGE });
    expect(notify).toHaveBeenCalledWith({ error: CHAT_BUSY_MESSAGE });
  });

  it('maps other HTTP failures, network errors and a stream with no final to FAILED', async () => {
    fetchMock.mockResolvedValueOnce(new Response('nope', { status: 500 }));
    const { result } = renderHook(() => useConversation());
    await act(() => result.current.send('a'));
    expect(result.current.records[1]).toMatchObject({ status: 'FAILED', error: CHAT_FAILED_MESSAGE });

    fetchMock.mockRejectedValueOnce(new TypeError('network'));
    await act(() => result.current.send('b'));
    expect(result.current.records[3]).toMatchObject({ status: 'FAILED', error: CHAT_FAILED_MESSAGE });

    fetchMock.mockResolvedValueOnce(streamOf([sse('status', { status: 'x' })]));
    await act(() => result.current.send('c'));
    expect(result.current.records[5]).toMatchObject({ status: 'FAILED', error: CHAT_FAILED_MESSAGE });
    expect(result.current.busy).toBe(false);
  });

  it('starts from a stored conversation and continues it by id', async () => {
    const initial: Conversation = {
      id: 'c9',
      title: 'Old',
      createdAt: '',
      updatedAt: '',
      messages: [
        { id: 'm1', role: 'USER', createdAt: '', text: 'hi', draftResult: null },
        {
          id: 'm2',
          role: 'ASSISTANT',
          createdAt: '',
          draftResult: { action: 'saved', reportId: 'r1' },
          answer: { answer: 'hello', steps: [{ action: 'calc', summary: 's' }], status: 'STOPPED' },
        },
      ],
    };
    fetchMock.mockResolvedValue(streamOf([sse('final', { answer: 'more', messageId: 'm4' })]));
    const { result } = renderHook(() => useConversation({ initial }));
    expect(result.current.title).toBe('Old');
    expect(result.current.conversationId).toBe('c9');
    expect(result.current.records[0]).toMatchObject({ kind: 'user', text: 'hi' });
    expect(result.current.records[1]).toMatchObject({
      status: 'STOPPED',
      answer: 'hello',
      messageId: 'm2',
      draftResult: { action: 'saved', reportId: 'r1' },
    });
    await act(() => result.current.send('again'));
    expect(lastBody().conversationId).toBe('c9');
  });
  describe('step results', () => {
    const good = { columns: ['Merchant'], rows: [['Swiggy']], totalRows: 1, truncated: false };

    it('maps the result of stored steps and drops malformed ones', () => {
      const initial: Conversation = {
        id: 'c9',
        title: 'Old',
        createdAt: '',
        updatedAt: '',
        messages: [
          {
            id: 'm2',
            role: 'ASSISTANT',
            createdAt: '',
            draftResult: null,
            answer: {
              answer: 'hello',
              status: 'COMPLETE',
              steps: [
                { action: 'run_sql', summary: 'a', result: good },
                { action: 'run_sql', summary: 'b', result: 'nope' },
                { action: 'run_sql', summary: 'c', result: { columns: 'x', rows: [] } },
                { action: 'run_sql', summary: 'd', result: { columns: ['A'], rows: ['x'] } },
                { action: 'run_sql', summary: 'e' },
              ] as never,
            },
          },
        ],
      };
      const { result } = renderHook(() => useConversation({ initial }));
      const steps = (result.current.records[0] as { steps: { result?: unknown }[] }).steps;
      expect(steps[0].result).toEqual(good);
      expect(steps.slice(1).map((s) => s.result)).toEqual([undefined, undefined, undefined, undefined]);
    });
  });

  describe('chat timing', () => {
    const turnEnds = () => flowMock.ends.filter((e) => e.name === 'chat.turn');
    const firstEnds = () => flowMock.ends.filter((e) => e.name === 'chat.first_event');

    it('ends first_event once with ok and turn ok with steps and server_ms on final', async () => {
      fetchMock.mockResolvedValue(streamOf(happy));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('hi');
      });
      expect(flowMock.start).toHaveBeenCalledWith('chat.first_event', undefined, 6 * 60 * 1000);
      expect(flowMock.start).toHaveBeenCalledWith('chat.turn', undefined, 6 * 60 * 1000);
      expect(firstEnds()).toEqual([{ name: 'chat.first_event', outcome: 'ok', context: undefined }]);
      expect(turnEnds()).toEqual([
        { name: 'chat.turn', outcome: 'ok', context: { steps: '1', server_ms: '1200' } },
      ]);
    });

    it('ends turn with error on an error event and closes first_event', async () => {
      fetchMock.mockResolvedValue(streamOf([sse('error', { message: 'boom' })]));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('hi');
      });
      expect(turnEnds().map((e) => e.outcome)).toEqual(['error']);
      expect(firstEnds().map((e) => e.outcome)).toEqual(['ok']);
    });

    it('ends both with error on a non-OK response', async () => {
      fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('hi');
      });
      expect(turnEnds().map((e) => e.outcome)).toEqual(['error']);
      expect(firstEnds().map((e) => e.outcome)).toEqual(['error']);
    });

    it('ends turn with error when the stream ends without a final', async () => {
      fetchMock.mockResolvedValue(streamOf([sse('conversation', { id: 'c1' })]));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('hi');
      });
      expect(turnEnds().map((e) => e.outcome)).toEqual(['error']);
    });

    it('records no turn when the user presses Stop', async () => {
      let push!: (t: string) => void;
      fetchMock.mockImplementation((_u: string, init: RequestInit) => {
        const s = openStream(init.signal as AbortSignal);
        push = s.push;
        return Promise.resolve(s.res);
      });
      const { result } = renderHook(() => useConversation());
      let p!: Promise<boolean>;
      act(() => {
        p = result.current.send('hi');
      });
      await waitFor(() => expect(push).toBeDefined());
      await act(async () => {
        push(sse('conversation', { id: 'c1' }));
      });
      await waitFor(() => expect(firstEnds()).toHaveLength(1));
      act(() => result.current.stop());
      await act(async () => {
        await p;
      });
      expect(turnEnds()).toEqual([]);
    });

    it('ends both flows with error when the response has no body', async () => {
      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('hi');
      });
      expect(turnEnds().map((e) => e.outcome)).toEqual(['error']);
      expect(firstEnds().map((e) => e.outcome)).toEqual(['error']);
    });

    it('starts fresh flows for a second turn and ends each handle once', async () => {
      fetchMock.mockImplementation(() => Promise.resolve(streamOf(happy)));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('one');
      });
      await act(async () => {
        await result.current.send('two');
      });
      expect(flowMock.start).toHaveBeenCalledTimes(4);
      expect(turnEnds()).toHaveLength(2);
      expect(firstEnds()).toHaveLength(2);
    });

    it('records nothing when Stop comes before the first event', async () => {
      fetchMock.mockImplementation((_u: string, init: RequestInit) => Promise.resolve(openStream(init.signal as AbortSignal).res));
      const { result } = renderHook(() => useConversation());
      let p!: Promise<boolean>;
      act(() => {
        p = result.current.send('hi');
      });
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      act(() => result.current.stop());
      await act(async () => {
        await p;
      });
      expect(flowMock.ends).toEqual([]);
    });

    it('sets server_ms to 0 for a zero duration and omits it when missing', async () => {
      fetchMock.mockResolvedValueOnce(streamOf([sse('final', { answer: 'a', durationMs: 0, messageId: 'm1' })]));
      fetchMock.mockResolvedValueOnce(streamOf([sse('final', { answer: 'b', messageId: 'm2' })]));
      const { result } = renderHook(() => useConversation());
      await act(async () => {
        await result.current.send('one');
      });
      await act(async () => {
        await result.current.send('two');
      });
      expect(turnEnds().map((e) => e.context)).toEqual([
        { steps: '0', server_ms: '0' },
        { steps: '0' },
      ]);
    });

    it('records nothing and stays stopped when Stop lands during a non-OK body read', async () => {
      fetchMock.mockImplementation((_u: string, init: RequestInit) =>
        Promise.resolve({
          ok: false,
          status: 500,
          body: {},
          json: () =>
            new Promise((_res, rej) =>
              (init.signal as AbortSignal).addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))),
            ),
        }),
      );
      const { result } = renderHook(() => useConversation());
      let p!: Promise<boolean>;
      act(() => {
        p = result.current.send('hi');
      });
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      act(() => result.current.stop());
      await act(async () => {
        await p;
      });
      expect(flowMock.ends).toEqual([]);
      expect((result.current.records[1] as { status: string }).status).toBe('STOPPED');
      expect(notify).not.toHaveBeenCalled();
    });
  });
});
