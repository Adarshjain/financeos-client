import type { LoanStatus } from '@/lib/loan.types';
import type { InstrumentType } from '@/lib/types';

export const keys = {
  transactions: {
    all: ['transactions'] as const,
    lists: () => [...keys.transactions.all, 'list'] as const,
    search: (params: Record<string, unknown> = {}) => [...keys.transactions.lists(), params] as const,
    cardOptions: () => [...keys.transactions.all, 'cardOptions'] as const,
    byId: (id: string) => [...keys.transactions.all, 'detail', id] as const,
    links: (transactionId: string) => [...keys.transactions.all, 'links', transactionId] as const,
    /** How many transactions need review: the list's chip and the nav badge. Under `all`, so any transaction change refreshes it. */
    /** The flagged-duplicate pairs the approve dialog lists, page by page. */
    reviewDuplicates: (params: Record<string, unknown> = {}) => [...keys.transactions.all, 'review-duplicates', params] as const,
    needsReviewCount: () => [...keys.transactions.all, 'needs-review-count'] as const,
    /** The recent category picks for a direction (OUT or IN). */
    categoryRecentAll: () => [...keys.transactions.all, 'category-recent'] as const,
    categoryRecent: (direction: 'OUT' | 'IN') => [...keys.transactions.categoryRecentAll(), direction] as const,
    /** Sort them: a page of the groups, and a page of one group's transactions. */
    uncategorizedSummary: () => [...keys.transactions.all, 'uncategorized-summary'] as const,
    /** Every page of the Sort them groups. */
    uncategorizedGroupsAll: () => [...keys.transactions.all, 'uncategorized-groups'] as const,
    /** Every page of every group's transactions. */
    uncategorizedGroupAll: () => [...keys.transactions.all, 'uncategorized-group'] as const,
    uncategorizedGroups: (page: number, size: number, q = '') => [...keys.transactions.uncategorizedGroupsAll(), page, size, q] as const,
    uncategorizedGroup: (groupKey: string, page: number, size: number) =>
      [...keys.transactions.uncategorizedGroupAll(), groupKey, page, size] as const,
  },

  accounts: {
    all: ['accounts'] as const,
    list: () => [...keys.accounts.all, 'list'] as const,
    byId: (id: string) => [...keys.accounts.all, 'detail', id] as const,
    cycleSummary: (id: string) => [...keys.accounts.all, 'cycleSummary', id] as const,
    cardholders: (accountId: string) => [...keys.accounts.all, 'cardholders', accountId] as const,
    identifiers: (accountId: string) => [...keys.accounts.all, 'identifiers', accountId] as const,
    // --- Dashboard widgets (cards & spending group) ---
    /** End-of-day balances for the last `days` days (GET /accounts/{id}/balance-series); under `all` so balance changes refresh it. */
    balanceSeries: (id: string, days: number) => [...keys.accounts.all, 'balanceSeries', id, days] as const,
  },

  tags: {
    all: ['tags'] as const,
    list: () => [...keys.tags.all, 'list'] as const,
  },

  /** The fixed category list (static). */
  categoryList: {
    all: ['category-list'] as const,
  },

  dashboards: {
    all: ['dashboards'] as const,
    list: () => [...keys.dashboards.all, 'list'] as const,
    byId: (id: string) => [...keys.dashboards.all, 'detail', id] as const,
    summary: () => [...keys.dashboards.all, 'summary'] as const,
    widget: (id: string, params: Record<string, unknown> = {}) =>
      [...keys.dashboards.all, 'widget', id, params] as const,
    /** The built-in widget catalog (GET /dashboards/builtins). */
    builtins: () => [...keys.dashboards.all, 'builtins'] as const,
  },

  // --- Dashboard widgets (cards & spending group) ---
  /** Derived insights; invalidated by `invalidateMoneyQueries` after transaction/account changes. */
  insights: {
    all: ['insights'] as const,
    /** GET /insights/emergency-fund. */
    emergencyFund: () => [...keys.insights.all, 'emergencyFund'] as const,
  },

  inbox: {
    all: ['inbox'] as const,
    list: () => [...keys.inbox.all, 'list'] as const,
    summary: () => [...keys.inbox.all, 'summary'] as const,
  },

  /** GET /shell/counts: the one poll that seeds the inbox, notifications and needs-review count keys. */
  shell: {
    counts: () => ['shell', 'counts'] as const,
  },

  notifications: {
    all: ['notifications'] as const,
    feed: (page: number, size: number) => [...keys.notifications.all, 'feed', page, size] as const,
    summary: () => [...keys.notifications.all, 'summary'] as const,
  },

  jobs: {
    all: ['jobs'] as const,
    list: (params: Record<string, unknown> = {}) => [...keys.jobs.all, 'list', params] as const,
    byId: (id: string) => [...keys.jobs.all, 'detail', id] as const,
  },

  investments: {
    all: ['investments'] as const,
    summary: () => [...keys.investments.all, 'summary'] as const,
    positions: () => [...keys.investments.all, 'positions'] as const,
    transactions: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'transactions', params] as const,
    dividends: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'dividends', params] as const,
    dividendSummary: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'dividendSummary', params] as const,
    dividendReceiptSummary: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'dividendReceiptSummary', params] as const,
    dividendReconciliation: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'dividendReconciliation', params] as const,
    dividendUnrecorded: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'dividendUnrecorded', params] as const,
    dividendsUnresolved: () => [...keys.investments.all, 'dividendsUnresolved'] as const,
    dividendSuggestions: () => [...keys.investments.all, 'dividendSuggestions'] as const,
    fno: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'fno', params] as const,
    /** One server page (with its total) of the instrument catalog: GET /instruments is paged and sorted; see useInstruments. */
    instruments: (params: Record<string, unknown> = {}) => [...keys.investments.all, 'instruments', params] as const,
    corporateActions: () => [...keys.investments.all, 'corporateActions'] as const,
    corporateActionsByInstrument: (instrumentId: string) => [...keys.investments.all, 'corporateActions', instrumentId] as const,
    priceHistory: (instrumentId: string) => [...keys.investments.all, 'priceHistory', instrumentId] as const,
    catalogSearch: (query: string, type?: InstrumentType) => [...keys.investments.all, 'catalogSearch', query, type] as const,
    // --- Dashboard widgets (investments & loans group) ---
    /** The tax_harvest widget: a financial year's booked gains + one page of open lots (GET /investments/tax/harvest). */
    taxHarvest: (params: { fy?: number; page: number; size: number }) =>
      [...keys.investments.all, 'taxHarvest', params] as const,
  },

  loans: {
    all: ['loans'] as const,
    list: (params: { status?: LoanStatus; page: number; size: number }) =>
      [...keys.loans.all, 'list', params] as const,
    summary: () => [...keys.loans.all, 'summary'] as const,
    byId: (id: string) => [...keys.loans.all, 'detail', id] as const,
    matchSuggestions: (id: string) => [...keys.loans.all, 'matchSuggestions', id] as const,
    /** Amortization schedule for a single loan (the server returns a grouping map; we normalise to a flat list). */
    schedule: (id: string) => [...keys.loans.all, 'schedule', id] as const,
  },

  lendings: {
    all: ['lendings'] as const,
    /** Paginated lending ledger entries, optionally scoped to one counterparty. */
    list: (params: { counterpartyId?: string; page: number; size: number }) =>
      [...keys.lendings.all, 'list', params] as const,
    /** Paginated counterparties list, optionally narrowed by a name search `q`,
     *  to nonzero balances (`outstanding`) and ordered by |net| (`sort: 'net'`).
     *  There is no single-counterparty GET endpoint; callers find one by id
     *  within a (typically large-page) list. */
    counterparties: (params: { page: number; size: number; q?: string; outstanding?: boolean; sort?: 'net' }) =>
      [...keys.lendings.all, 'counterparties', params] as const,
    /** Best counterparty name match for a transaction description. */
    counterpartySuggestion: (text: string) =>
      [...keys.lendings.all, 'counterparty-suggestion', text] as const,
    /** Upcoming obligations within a rolling window of `months`. */
    obligations: (months: number) => [...keys.lendings.all, 'obligations', months] as const,
    matchSuggestions: (counterpartyId: string) =>
      [...keys.lendings.all, 'match-suggestions', counterpartyId] as const,
  },

  rewards: {
    all: ['rewards'] as const,
    // Rules/capBuckets/milestones/config are all scoped to a single account —
    // without the accountId in the key, switching accounts would keep serving
    // the previous account's cached list.
    rules: (accountId: string) => [...keys.rewards.all, 'rules', accountId] as const,
    capBuckets: (accountId: string) => [...keys.rewards.all, 'capBuckets', accountId] as const,
    milestones: (accountId: string) => [...keys.rewards.all, 'milestones', accountId] as const,
    config: (accountId: string) => [...keys.rewards.all, 'config', accountId] as const,
    report: (accountId: string, from: string, to: string) =>
      [...keys.rewards.all, 'report', accountId, from, to] as const,
    lines: (params: Record<string, unknown> = {}) => [...keys.rewards.all, 'lines', params] as const,
    /** Every rule / milestone / cap bucket of the user across cards (the dashboard widget params form). */
    allRules: () => [...keys.rewards.all, 'rules', 'all'] as const,
    allMilestones: () => [...keys.rewards.all, 'milestones', 'all'] as const,
    allCapBuckets: () => [...keys.rewards.all, 'capBuckets', 'all'] as const,
    /** Every reward tracker widget's data (the batched POST /rewards/trackers read). */
    trackerAll: () => [...keys.rewards.all, 'tracker'] as const,
    tracker: (kind: 'rule' | 'milestone' | 'cap' | 'total', idOrParams: string | Record<string, unknown>) =>
      [...keys.rewards.trackerAll(), kind, idOrParams] as const,
  },

  rules: {
    all: ['rules'] as const,
    list: (params: Record<string, unknown> = {}) => [...keys.rules.all, 'list', params] as const,
    preview: (params: Record<string, unknown> = {}) => [...keys.rules.all, 'preview', params] as const,
  },

  reports: {
    all: ['reports'] as const,
    list: () => [...keys.reports.all, 'list'] as const,
    catalog: () => [...keys.reports.all, 'catalog'] as const,
    fieldValues: (datasource: string) => [...keys.reports.all, 'fieldValues', datasource] as const,
    byId: (id: string) => [...keys.reports.all, 'detail', id] as const,
    run: (id: string, params: Record<string, unknown> = {}) => [...keys.reports.all, 'run', id, params] as const,
    /** A KPI's underlying rows: `source` names the KPI (saved id / ad-hoc request / built-in key + params). */
    underlying: (source: Record<string, unknown>, params: Record<string, unknown> = {}) =>
      [...keys.reports.all, 'underlying', source, params] as const,
    /** One row's breakdown (`params` = {size}) or one of its section pages (`params` = {section, page, size, sort}). */
    breakdown: (datasource: string, rowId: string, params: Record<string, unknown> = {}) =>
      [...keys.reports.all, 'breakdown', datasource, rowId, params] as const,
  },

  settings: {
    all: ['settings'] as const,
    llmKeys: () => [...keys.settings.all, 'llmKeys'] as const,
    llmRouting: () => [...keys.settings.all, 'llmRouting'] as const,
    llmRoutingOptions: () => [...keys.settings.all, 'llmRoutingOptions'] as const,
    llmHealth: () => [...keys.settings.all, 'llmHealth'] as const,
    llmCatalog: () => [...keys.settings.all, 'llmCatalog'] as const,
    gmailConnection: () => [...keys.settings.all, 'gmailConnection'] as const,
    gmailBankDomains: () => [...keys.settings.all, 'gmailBankDomains'] as const,
    gmailSenders: () => [...keys.settings.all, 'gmailSenders'] as const,
    gmailEmailContent: (ledgerId: string) => [...keys.settings.all, 'gmailEmailContent', ledgerId] as const,
    /** Every Gmail attention query, whatever its params (for invalidation). */
    gmailAttentionAll: () => [...keys.settings.all, 'gmailAttention'] as const,
    gmailAttention: (params: Record<string, unknown> = {}) => [...keys.settings.all, 'gmailAttention', params] as const,
    deletionSummary: () => [...keys.settings.all, 'deletionSummary'] as const,
    notifications: () => [...keys.settings.all, 'notifications'] as const,
    pushPublicKey: () => [...keys.settings.all, 'pushPublicKey'] as const,
  },

  epf: {
    all: ['epf'] as const,
    withdrawals: (transactionId: string) => [...keys.epf.all, 'withdrawals', transactionId] as const,
    employers: () => [...keys.epf.all, 'employers'] as const,
  },

  nps: {
    all: ['nps'] as const,
  },

  diagnostics: {
    all: ['diagnostics'] as const,
    lookup: (ref: string, type: string) => [...keys.diagnostics.all, ref, type] as const,
  },

  bills: {
    all: ['bills'] as const,
    /** All cards, or one card when `accountId` is given. */
    list: (params: { accountId?: string | null; includeClosedUnpaid?: boolean } = {}) =>
      [...keys.bills.all, 'list', params] as const,
    /** The /statements list: every open card plus closed cards that still owe. The page's server prefetch and its hook both use it. */
    statementList: () => [...keys.bills.all, 'list', { includeClosedUnpaid: true }] as const,
    /** Spend on a set of statements (ids sorted by the caller so the key is stable). */
    spendSummary: (statementIds: string[], top?: number) =>
      [...keys.bills.all, 'spendSummary', statementIds, top ?? null] as const,
    /** A bill is keyed by its statement. */
    byStatement: (statementId: string) => [...keys.bills.all, 'detail', statementId] as const,
    /** Bank debits that could be a statement's payment, for one amount (null = what is left). */
    paymentCandidates: (statementId: string, amount: number | null) =>
      [...keys.bills.all, 'paymentCandidates', statementId, amount] as const,
  },

  statements: {
    all: ['statements'] as const,
    byAccount: (accountId: string) => [...keys.statements.all, 'byAccount', accountId] as const,
    detail: (id: string) => [...keys.statements.all, 'detail', id] as const,
  },

  /** GET /held-uploads: statement files waiting for an account. */
  heldUploads: {
    all: ['held-uploads'] as const,
  },

  recurring: {
    all: ['recurring'] as const,
    proposals: () => [...keys.recurring.all, 'proposals'] as const,
  },

  obligations: {
    all: ['obligations'] as const,
    upcoming: (params: { months: number; kinds?: string[] }) =>
      [...keys.obligations.all, 'upcoming', params] as const,
  },
};
