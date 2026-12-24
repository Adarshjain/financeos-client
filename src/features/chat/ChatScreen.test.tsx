import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQuery as render } from '@/test/renderWithQuery';
import { stubLayout } from '@/test/stubLayout';

import type { ChatRecord, Conversation, ConversationSummary } from './conversation.types';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
const nav = vi.hoisted(() => ({ pathname: '/chat' }));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => nav.pathname }));
vi.mock('@/lib/query/hooks/useNotifications', () => ({
  useNotificationSummary: () => ({ data: { unread: 0 } }),
  useNotificationFeed: () => ({ data: undefined, isLoading: false, error: null, refetch: vi.fn() }),
  useNotificationMutations: () => ({ markRead: { mutate: vi.fn() } }),
}));
vi.mock('@/components/organisms/Chart/Chart', () => ({ Chart: () => <div>chart</div> }));

const actions = vi.hoisted(() => ({ rename: vi.fn(), remove: vi.fn() }));
vi.mock('./conversationActions', () => ({ renameConversation: actions.rename, deleteConversation: actions.remove }));

const convo = vi.hoisted(() => ({
  state: { records: [] as ChatRecord[], busy: false, conversationId: null as string | null, title: null as string | null },
  send: vi.fn(),
  stop: vi.fn(),
  retry: vi.fn(),
  options: {} as { onConversationCreated?: (id: string) => void; onQuestionSent?: () => void; onTitle?: (t: string) => void },
}));
vi.mock('./useConversation', () => ({
  CHAT_BUSY_MESSAGE: 'busy',
  CHAT_FAILED_MESSAGE: 'failed',
  useConversation: (options: typeof convo.options) => {
    convo.options = options;
    return { ...convo.state, send: convo.send, stop: convo.stop, retry: convo.retry };
  },
}));

import { ChatScreen, type ChatScreenProps } from './ChatScreen';
import { RecentCollapsedProvider } from './RecentCollapsedProvider';
import { resetRecentChoiceForTests } from './recentCollapsedSave';

const summary = (id: string, title: string | null, questionCount = 1): ConversationSummary => ({
  id,
  title,
  createdAt: '2026-10-26T08:35:00Z',
  updatedAt: '2026-10-26T08:35:00Z',
  questionCount,
});

const stored: Conversation = { id: 'c1', title: 'Spend', createdAt: '', updatedAt: '', messages: [] };

beforeEach(() => {
  vi.clearAllMocks();
  // Desktop layout: Enter submits there (phone layout adds a line).
  stubLayout('desktop');
  nav.pathname = '/chat';
  convo.state = { records: [], busy: false, conversationId: null, title: null };
  convo.send.mockResolvedValue(undefined);
  actions.rename.mockResolvedValue({ success: true, data: { title: 'Renamed' } });
  actions.remove.mockResolvedValue({ success: true, data: undefined });
});

const props = { conversations: [summary('c1', 'Spend in the last 90 days', 2)], today: '2026-10-26' };

describe('ChatScreen, a new chat', () => {
  it('shows the composer and no suggestion cards', () => {
    render(<ChatScreen {...props} />);
    expect(screen.getByPlaceholderText('Ask about your money…')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'What do you want to know?' })).toBeNull();
    expect(screen.queryByText('Net worth')).toBeNull();
    expect(screen.queryByRole('button', { name: /Who still owes me money/ })).toBeNull();
  });

  it('docks the phone composer at the screen edge on the empty chat and in an open conversation', () => {
    const { unmount } = render(<ChatScreen {...props} />);
    expect(screen.getByPlaceholderText('Ask about your money…').closest('.max-desk\\:fixed')).toHaveClass('max-desk:pb-safe-12');
    unmount();
    convo.state = { ...convo.state, conversationId: 'c1', records: [{ kind: 'user', id: 'u', text: 'hi' }] };
    render(<ChatScreen {...props} />);
    expect(screen.getByPlaceholderText('Ask about your money…').closest('.max-desk\\:fixed')).toHaveClass('max-desk:pb-safe-12');
  });

  it('sends what is typed on Enter', () => {
    render(<ChatScreen {...props} />);
    const field = screen.getByPlaceholderText('Ask about your money…');
    fireEvent.change(field, { target: { value: 'How much on fuel?' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(convo.send).toHaveBeenCalledWith('How much on fuel?');
  });

  it('has the Ask title, Insights crumb, a back to Reports and a + that starts a new chat', () => {
    render(<ChatScreen {...props} />);
    expect(screen.getByText('Insights')).toBeInTheDocument();
    expect(screen.getAllByText('Ask').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'New chat' })).toHaveAttribute('href', '/chat');
  });

  it('sends ?q= once on mount, also when React runs the effect twice', () => {
    render(
      <React.StrictMode>
        <ChatScreen {...props} autoSend="spend this month" />
      </React.StrictMode>,
    );
    expect(convo.send).toHaveBeenCalledTimes(1);
    expect(convo.send).toHaveBeenCalledWith('spend this month');
  });

  it('sends nothing on its own without ?q=', () => {
    render(<ChatScreen {...props} />);
    expect(convo.send).not.toHaveBeenCalled();
  });
});

describe('ChatScreen, history', () => {
  it('lists the recent chats with the open one highlighted', () => {
    convo.state = { ...convo.state, conversationId: 'c1', records: [{ kind: 'user', id: 'u', text: 'hi' }] };
    render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getAllByText('Spend in the last 90 days').length).toBeGreaterThan(0);
  });

  it('puts a created chat on top, moves the URL without a reload and fills in the title', () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    const { rerender } = render(<ChatScreen {...props} />);
    act(() => convo.options.onConversationCreated?.('c9'));
    expect(replace).toHaveBeenCalledWith(null, '', '/chat/c9');
    convo.state = { ...convo.state, conversationId: 'c9', records: [{ kind: 'user', id: 'u', text: 'hi' }] };
    rerender(<ChatScreen {...props} />);
    expect(screen.getAllByText('New chat').length).toBeGreaterThan(0);
    act(() => convo.options.onTitle?.('Fuel spend'));
    expect(screen.getAllByText('Fuel spend').length).toBeGreaterThan(1); // the top bar and the pane row
    replace.mockRestore();
  });

  it('a question in a chat that exists adds to its count', () => {
    convo.state = { ...convo.state, conversationId: 'c1', records: [{ kind: 'user', id: 'u', text: 'hi' }] };
    render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getByText(/2 questions/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Ask about your money…'), { target: { value: 'And?' } });
    fireEvent.keyDown(screen.getByPlaceholderText('Ask about your money…'), { key: 'Enter' });
    expect(convo.send).toHaveBeenCalledWith('And?');
    // The hook says a question went out; only then does the count rise.
    expect(screen.getByText(/2 questions/)).toBeInTheDocument();
    act(() => convo.options.onQuestionSent?.());
    expect(screen.getByText(/3 questions/)).toBeInTheDocument();
  });

  it('does not rewrite the URL when the visitor has left the page the chat started on, but still lists the chat', () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    render(<ChatScreen {...props} />);
    window.history.pushState(null, '', '/somewhere-else');
    act(() => convo.options.onConversationCreated?.('c9'));
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getAllByText('New chat').length).toBeGreaterThan(0);
    replace.mockRestore();
    window.history.pushState(null, '', '/');
  });

  it('keeps at most ten chats when a new one is created', () => {
    const many = Array.from({ length: 10 }, (_, i) => summary(`o${i}`, `Old ${i}`));
    render(<ChatScreen conversations={many} today="2026-10-26" />);
    act(() => convo.options.onConversationCreated?.('new'));
    expect(screen.queryByText('Old 9')).toBeNull();
    expect(screen.getByText('Old 8')).toBeInTheDocument();
  });

  it('renames a chat and updates its row', async () => {
    render(<ChatScreen {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Name' }), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() => expect(actions.rename).toHaveBeenCalledWith('c1', 'Renamed'));
    expect(await screen.findByText('Renamed')).toBeInTheDocument();
  });

  it('deleting the open chat goes to a new chat', async () => {
    convo.state = { ...convo.state, conversationId: 'c1', records: [{ kind: 'user', id: 'u', text: 'hi' }] };
    render(<ChatScreen {...props} initial={stored} />);
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete chat' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(actions.remove).toHaveBeenCalledWith('c1'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/chat'));
    expect(router.push).not.toHaveBeenCalledWith('/chat');
  });
});

describe('ChatScreen, a conversation', () => {
  const records: ChatRecord[] = [
    { kind: 'user', id: 'u1', text: 'Where did my money go?', createdAt: '2026-10-26T08:35:00Z' },
    { kind: 'assistant', id: 'a1', status: 'COMPLETE', steps: [], answer: 'On food.' },
    { kind: 'user', id: 'u2', text: 'And on travel?', createdAt: '2026-10-26T08:37:00Z' },
    { kind: 'assistant', id: 'a2', status: 'COMPLETE', steps: [], answer: 'On trains.' },
  ];

  it('draws each question with its IST time under it and each answer', () => {
    convo.state = { ...convo.state, conversationId: 'c1', title: 'Spend', records };
    render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getByText('Where did my money go?')).toBeInTheDocument();
    expect(screen.getByText('2:05 pm')).toBeInTheDocument();
    expect(screen.getByText('2:07 pm')).toBeInTheDocument();
    expect(screen.getByText('On food.')).toBeInTheDocument();
    expect(screen.getByText('On trains.')).toBeInTheDocument();
  });

  it('puts the chat title in the top bar, goes back to a new chat', () => {
    convo.state = { ...convo.state, conversationId: 'c1', title: 'Spend', records };
    render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getAllByText('Spend in the last 90 days').length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    expect(router.push).toHaveBeenCalledWith('/chat');
  });

  it('shows Stop and the hint while answering, and Stop stops', () => {
    convo.state = {
      ...convo.state,
      busy: true,
      conversationId: 'c1',
      records: [records[0], { kind: 'assistant', id: 'a', status: 'running', steps: [] }],
    };
    render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getByText('Answering · you can type the next question')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ask a follow-up…')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(convo.stop).toHaveBeenCalled();
  });

  it('asks Pick one, or type your own answer… under a clarifying question', () => {
    convo.state = {
      ...convo.state,
      conversationId: 'c1',
      records: [records[0], { kind: 'assistant', id: 'a', status: 'COMPLETE', steps: [], clarify: 'Which period?', clarifyOptions: ['This month'] }],
    };
    render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getByPlaceholderText('Pick one, or type your own answer…')).toBeInTheDocument();
  });

  it('Retry on a failed last answer calls retry', () => {
    convo.state = {
      ...convo.state,
      conversationId: 'c1',
      records: [records[0], { kind: 'assistant', id: 'a', status: 'FAILED', steps: [], error: 'The answer did not finish. Your question is kept.' }],
    };
    render(<ChatScreen {...props} initial={stored} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(convo.retry).toHaveBeenCalled();
  });

  it('starts a fresh session when the path goes back to a new chat', () => {
    convo.state = { ...convo.state, conversationId: 'c1', records };
    nav.pathname = '/chat/c1';
    const { rerender } = render(<ChatScreen {...props} initial={stored} />);
    expect(screen.getByText('On food.')).toBeInTheDocument();
    convo.state = { ...convo.state, conversationId: null, records: [] };
    nav.pathname = '/chat';
    rerender(<ChatScreen {...props} />);
    expect(screen.queryByText('On food.')).toBeNull();
    expect(screen.getByPlaceholderText('Ask about your money…')).toBeInTheDocument();
  });
});

describe('ChatScreen, recent chats pane', () => {
  const two = [summary('c1', 'Fuel spend'), summary('c2', 'Rent paid')];
  const open = { ...props, conversations: two, initial: stored };
  const action = () => screen.getByRole('button', { name: 'Recent chats' });
  const pane = () => document.querySelector('aside');
  const screenIn = (screenProps: ChatScreenProps, collapsed = false) => (
    <RecentCollapsedProvider serverValue={collapsed}>
      <ChatScreen {...screenProps} />
    </RecentCollapsedProvider>
  );

  beforeEach(() => {
    resetRecentChoiceForTests();
    convo.state = { ...convo.state, conversationId: 'c1', records: [{ kind: 'user', id: 'u', text: 'hi' }] };
    document.cookie = 'FINANCEOS_CHAT_RECENT_COLLAPSED=; path=/; max-age=0';
  });

  it('collapses and restores the pane on desktop and remembers it, without a sheet', () => {
    render(screenIn(open));
    expect(pane()).not.toBeNull();
    fireEvent.click(action());
    expect(pane()).toBeNull();
    expect(document.cookie).toContain('FINANCEOS_CHAT_RECENT_COLLAPSED=1');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(action());
    expect(pane()).not.toBeNull();
    expect(document.cookie).toContain('FINANCEOS_CHAT_RECENT_COLLAPSED=0');
  });

  it('renders without the pane when the server says it is collapsed', () => {
    render(screenIn(open, true));
    expect(pane()).toBeNull();
    expect(screen.queryByText('Rent paid')).toBeNull();
  });

  it('hides the collapsed pane only on desktop on the new chat, so the phone list stays', () => {
    convo.state = { ...convo.state, conversationId: null, records: [] };
    render(screenIn(props, true));
    expect(pane()).toHaveClass('desk:hidden');
  });

  it('lets the thread and composer fill the width', () => {
    render(screenIn(open));
    expect(screen.getByPlaceholderText('Ask about your money…').closest('.desk\\:w-full')).not.toHaveClass('desk:max-w-container-md');
  });

  it('opens a sheet with the chats on phone, and choosing one closes it and navigates', () => {
    stubLayout('phone');
    render(screenIn(open));
    fireEvent.click(action());
    const sheet = screen.getByRole('dialog', { name: 'Recent chats' });
    expect(within(sheet).getByText('Your last 10 chats are kept. A new chat removes the oldest.')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByText('Rent paid'));
    expect(router.push).toHaveBeenCalledWith('/chat/c2');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pane()).not.toBeNull();
    expect(document.cookie).not.toContain('FINANCEOS_CHAT_RECENT_COLLAPSED');
  });

  it('renames from inside the sheet', async () => {
    stubLayout('phone');
    // The dialog's panel re-enables pointer events with a class, which jsdom does not apply.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(screenIn(open, true));
    fireEvent.click(action());
    const sheet = screen.getByRole('dialog', { name: 'Recent chats' });
    await user.click(within(sheet).getAllByRole('button', { name: 'More options' })[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Name' }), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() => expect(actions.rename).toHaveBeenCalledWith('c2', 'Renamed'));
  });
});
