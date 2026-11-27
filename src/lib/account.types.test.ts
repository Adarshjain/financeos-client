import { describe, expect, it } from 'vitest';

import { supportsFileImport, supportsIngestion, usesTableImport } from './account.types';
import { AccountType } from './types';

describe('account type capabilities', () => {
  it('keeps ingestion (ingest date, Gmail) to bank accounts and cards', () => {
    expect(supportsIngestion(AccountType.BANK_ACCOUNT)).toBe(true);
    expect(supportsIngestion(AccountType.CREDIT_CARD)).toBe(true);
    expect(supportsIngestion(AccountType.GENERIC)).toBe(false);
    expect(supportsIngestion(AccountType.BROKER)).toBe(false);
  });

  it('lets bank, card and wallet accounts import a file, not brokers', () => {
    expect(supportsFileImport(AccountType.BANK_ACCOUNT)).toBe(true);
    expect(supportsFileImport(AccountType.CREDIT_CARD)).toBe(true);
    expect(supportsFileImport(AccountType.GENERIC)).toBe(true);
    expect(supportsFileImport(AccountType.BROKER)).toBe(false);
  });

  it('reads a wallet file as a table, nothing else', () => {
    expect(usesTableImport(AccountType.GENERIC)).toBe(true);
    expect(usesTableImport(AccountType.BANK_ACCOUNT)).toBe(false);
    expect(usesTableImport(AccountType.CREDIT_CARD)).toBe(false);
  });
});
