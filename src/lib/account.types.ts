import { todayInAppZone } from '@/lib/date-range';
import { AccountType, FinancialPosition } from '@/lib/types';

export interface AccountRequestBase {
  name: string;
  excludeFromNetAsset?: boolean;
  financialPosition?: FinancialPosition;
  description?: string;
  /** Create only: the suggestion this account is created from; the server marks it added. */
  fromSuggestionId?: string | null;
}

export type BankAccountRequest = AccountRequestBase & {
  type: AccountType.BANK_ACCOUNT;
  /** Bank id from the server's list; required by the Dinero form. */
  bank?: string | null;
  openingBalance?: number;
  last4?: string;
  /** The account's one open debit card, on its primary holder (create only). */
  debitCard?: { last4: string };
  /** Earlier numbers of the debit card, saved closed; `closedOn` defaults to today on the server (create only). */
  earlierCards?: { last4: string; closedOn?: string }[];
  ingestFromDate?: string | null;
  /**
   * Write-only. Verified against the running backend: the value is accepted on
   * create/update but never appears in any account response (list, single GET,
   * or the create response body), so it is deliberately absent from the
   * `BankAccount`/`CreditCard` response types. Declaring it there previously
   * implied the secret was served to the browser, and made the UI's
   * "password is set" indicators unreachable.
   *
   * Surfacing whether one is set would need a `hasStatementPassword` boolean
   * from the backend.
   */
  statementPassword?: string;
};

/**
 * The shared limit a credit card account draws on, sent with the account. With `id`: join that
 * pool (a `name` or `creditLimit` also renames or re-limits it for every account in it). Without:
 * create a pool from `name` + `creditLimit`. Sending `null` takes the account out of any pool.
 */
export interface CreditLimitPoolRequest {
  id?: string | null;
  name?: string | null;
  creditLimit?: number | null;
}

/** A shared limit with live usage across all of its accounts (server-computed). */
export interface CreditLimitPool {
  id: string;
  name: string;
  creditLimit: number;
  /** What every account in the pool owes now, closed ones included. */
  owed: number;
  available: number;
  utilizationPct?: number | null;
  memberCount: number;
  /** Accounts in the pool that are not closed; a pool counts towards total limit while any is open. */
  openMemberCount: number;
}

export type CreditCardRequest = AccountRequestBase & {
  type: AccountType.CREDIT_CARD;
  bank?: string | null;
  last4: string;
  /** Last 6 digits of the card; blank on update keeps the stored one. */
  last6?: string;
  /** Required unless `limitPool` is set; for a pooled account an optional cap inside the pool. */
  creditLimit?: number | null;
  limitPool?: CreditLimitPoolRequest | null;
  ingestFromDate?: string | null;
  /** Card membership anniversary (required) — anchors anniversary-year reward windows. */
  anniversaryDate: string;
  statementPassword?: string;
  replacesAccountId?: string | null;
  issuer?: string | null;
  productName?: string | null;
  /** Add-on cards saved with the account, each on its own holder (create only). */
  addonCards?: { last4: string; relationship: Exclude<CardholderRelationship, 'SELF'>; holderName?: string }[];
  /** Earlier numbers of the primary card, saved closed; `closedOn` defaults to today on the server (create only). */
  earlierCards?: { last4: string; closedOn?: string }[];
};

export type BrokerRequest = AccountRequestBase & {
  type: AccountType.BROKER;
  provider: string;
  clientId?: string;
  cashBalance?: number;
};

export type GenericAccountRequest = AccountRequestBase & {
  type: AccountType.GENERIC;
  openingBalance?: number;
};

export type AccountRequest = BankAccountRequest | CreditCardRequest | BrokerRequest | GenericAccountRequest;

export interface CloseAccountRequest {
  closedOn?: string;
}

/**
 * Fields common to every account. Deliberately NOT a member of the `Account`
 * union and deliberately without a `type` field.
 */
export interface AccountBase {
  id: string;
  name: string;
  excludeFromNetAsset?: boolean;
  financialPosition?: FinancialPosition;
  description?: string;
  closedOn?: string | null;
  /** No activity for 90 days and a zero balance: the account page offers to close it. */
  suggestClose?: boolean;
  warnings?: string[];
  balance?: number | null;
  balanceAnchored?: boolean | null;
  reconciliationGap?: number | null;
  anchorDate?: string | null;
  /** Newest transaction date (yyyy-mm-dd); null when none or for brokers. Set by the account list and detail endpoints only. */
  lastTransactionDate?: string | null;
  /** When the account was added (instant). */
  createdAt?: string;
  /** Older Gmail mail still being fetched; null once done. */
  gmailFetch?: { monthsDone: number; monthsTotal: number } | null;
}

export type AccountStatus = 'ACTIVE' | 'CLOSING' | 'CLOSED';

export function getAccountStatus(account: AccountBase, asOf: string = todayInAppZone()): AccountStatus {
  if (!account.closedOn) return 'ACTIVE';
  return account.closedOn > asOf ? 'CLOSING' : 'CLOSED';
}

export function isAccountClosed(account: AccountBase, asOf?: string): boolean {
  return getAccountStatus(account, asOf) === 'CLOSED';
}

export function isAccountClosing(account: AccountBase, asOf?: string): boolean {
  return getAccountStatus(account, asOf) === 'CLOSING';
}

export type BankAccount = AccountBase & {
  type: AccountType.BANK_ACCOUNT;
  bank?: string | null;
  openingBalance?: string;
  last4?: string;
  ingestFromDate?: string | null;
  lastStatementDate?: string | null;
  cardholders?: Cardholder[];
};

export type CardholderRole = 'PRIMARY' | 'ADDON';
/** Mirrors the server enum `CardholderRelationship` exactly — no `FRIEND` value exists there. */
export type CardholderRelationship = 'SELF' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'SIBLING' | 'OTHER';
export type CardRelationship = CardholderRelationship; // backward compat alias

export interface Card {
  id: string;
  accountId?: string;
  cardholderId: string;
  last4: string;
  issuedOn?: string | null;
  isOpen?: boolean;
  closedOn?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Cardholder {
  id: string;
  accountId: string;
  role: CardholderRole;
  personName?: string | null;
  relationship?: CardholderRelationship | null;
  spendLimit?: number | null;
  openedOn?: string | null;
  closedOn?: string | null;
  effectiveClosedOn?: string | null;
  cards: Card[];
  currentLast4?: string | null;
  transactionCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

// Backward compatibility alias for UI components during transition
export type AccountCard = Cardholder;

/** True once a cardholder line has effectively ended — its own closure or its account's, whichever came first. */
export function isCardholderClosed(cardholder: Cardholder, asOf: string = todayInAppZone()): boolean {
  const effective = cardholder.effectiveClosedOn ?? cardholder.closedOn;
  return !!effective && effective <= asOf;
}

export function isCardLineClosed(cardholder: Cardholder, asOf?: string): boolean {
  return isCardholderClosed(cardholder, asOf);
}

export function accountHasActiveCard(account: CreditCard): boolean {
  if (account.closedOn && account.closedOn <= todayInAppZone()) {
    return false;
  }
  if (!account.cardholders || account.cardholders.length === 0) {
    return !account.closedOn;
  }
  return account.cardholders.some(ch => !isCardholderClosed(ch) && (ch.cards || []).some(c => !c.closedOn));
}

export interface CreateCardholderRequest {
  personName: string;
  relationship?: CardholderRelationship;
  spendLimit?: number | null;
  last4?: string;
  openedOn?: string;
  issuedOn?: string;
  fromSuggestionId?: string;
}

export interface UpdateCardholderRequest {
  personName?: string;
  relationship?: CardholderRelationship;
  spendLimit?: number | null;
}

export interface CreateCardRequest {
  last4: string;
  issuedOn?: string;
  /** Set for a past card: it was already closed, and is allowed beside an active card. */
  closedOn?: string;
  fromSuggestionId?: string;
}

export interface ReplaceCardRequest {
  newLast4: string;
  issuedOn?: string;
  fromSuggestionId?: string;
}

export interface CloseCardholderRequest {
  closedOn?: string;
}

export interface CloseCardRequest {
  closedOn?: string;
}

// Request type aliases
export type CreateAccountCardRequest = CreateCardholderRequest;
export type UpdateAccountCardRequest = UpdateCardholderRequest;
export type ReplaceCardInstanceRequest = ReplaceCardRequest;

export type CreditCard = AccountBase & {
  type: AccountType.CREDIT_CARD;
  bank?: string | null;
  ingestFromDate?: string | null;
  last4: string;
  /** The account's own limit; null for a pooled account that can use the whole pool. */
  creditLimit: number | null;
  /** Last 6 digits of the card, kept for banks whose statement password needs them. */
  last6?: string | null;
  anniversaryDate?: string | null;
  lastStatementDate?: string | null;
  cardholders?: Cardholder[];
  replacesAccountId?: string | null;
  issuer?: string | null;
  productName?: string | null;
  /**
   * Live owed ÷ limit in percent (server-computed, 1 decimal); for a pooled card, what all of
   * the pool's accounts owe ÷ the shared limit. Null without a positive limit.
   */
  utilizationPct?: number | null;
  /**
   * The limit utilisation is measured against (server): the shared limit for a pooled
   * card, else the card's credit limit, else the latest statement's; null when none is positive.
   */
  effectiveCreditLimit?: number | null;
  /** The shared limit this account draws on; null when it has its own limit only. */
  limitPool?: CreditLimitPool | null;
};

export type Broker = AccountBase & {
  type: AccountType.BROKER;
  provider?: string;
  clientId?: string;
  cashBalance?: number;
};

export type GenericAccount = AccountBase & {
  type: AccountType.GENERIC;
  openingBalance?: string;
};

export type Account = BankAccount | CreditCard | Broker | GenericAccount;

/**
 * Account types that can receive statements (file upload) and Gmail transaction alerts, and
 * therefore carry an ingest watermark (`ingestFromDate`). Brokers are fed by broker imports, and
 * Wallet/Cash (generic) accounts have no ingest date or Gmail alerts: the server omits
 * `ingestFromDate` from their DTOs. Wallets still take a manual Excel/CSV import (see
 * `supportsFileImport`) and keep a Statements archive of those uploads.
 */
export const INGEST_CAPABLE_ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set([
  AccountType.BANK_ACCOUNT,
  AccountType.CREDIT_CARD,
]);

export function supportsIngestion(type: AccountType): boolean {
  return INGEST_CAPABLE_ACCOUNT_TYPES.has(type);
}

/** Account types that take a file import on the Import page: statements (bank, card) or a table (wallet). */
export function supportsFileImport(type: AccountType): boolean {
  return supportsIngestion(type) || type === AccountType.GENERIC;
}

/** Account types whose file is an Excel/CSV table the user maps column by column (wallets). */
export function usesTableImport(type: AccountType): boolean {
  return type === AccountType.GENERIC;
}

/** The Gmail ingest watermark, or `undefined` for account types that have none. */
export function getIngestFromDate(account: Account): string | null | undefined {
  return account.type === AccountType.BANK_ACCOUNT || account.type === AccountType.CREDIT_CARD
    ? account.ingestFromDate
    : undefined;
}

/**
 * Type guard for filtering a mixed `Account[]` down to one variant.
 */
export function isAccountOfType<T extends AccountType>(type: T) {
  return (account: Account): account is Extract<Account, { type: T }> =>
    account.type === type;
}