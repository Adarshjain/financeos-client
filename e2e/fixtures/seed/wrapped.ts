import type { ApiClient } from '../api';
import { istNow } from '../dates';
import { createBankAccount } from './accounts';
import { createTransaction } from './transactions';

/**
 * Two past calendar years of manual transactions for the year-in-review. `year` (last year) holds counted spending of
 * 4400 (Food 3000, Shopping 1100, uncategorised 300) with a payment on 1 Jan and on 31 Dec, plus a self transfer,
 * a gift, a salary and a refund; the year before holds one Food payment of 600 on 31 Dec.
 */
export async function seedWrapped(api: ApiClient) {
  const year = istNow().getUTCFullYear() - 1;
  const account = await createBankAccount(api, { name: 'Zxqv Wrapped Bank' });
  const add = (date: string, amount: number, description: string, categoryKey?: string) =>
    createTransaction(api, account.id, { date, amount, description, categoryKey });

  await add(`${year}-01-01`, -1000, 'Zxqv Alpha', 'food');
  await add(`${year}-06-10`, -2000, 'Zxqv Delta', 'food');
  await add(`${year}-06-15`, -700, 'Zxqv Bravo', 'shopping');
  await add(`${year}-06-20`, -300, 'Zxqv Unsorted');
  await add(`${year}-12-31`, -400, 'Zxqv Echo', 'shopping');
  await add(`${year}-06-21`, -5000, 'Zxqv Own Move', 'self_transfer');
  await add(`${year}-06-22`, -900, 'Zxqv Present', 'gifts');
  await add(`${year}-06-25`, 50000, 'Zxqv Pay', 'salary');
  await add(`${year}-06-26`, 250, 'Zxqv Money Back', 'refund');
  await add(`${year - 1}-12-31`, -600, 'Zxqv Older', 'food');

  return { year, account };
}
