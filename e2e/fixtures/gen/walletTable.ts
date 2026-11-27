import ExcelJS from 'exceljs';

/** A wallet export: a signed amount (minus = money out) under plain headers. Invented values only. */
export interface WalletRow {
  /** yyyy-MM-dd; written as dd/MM/yyyy. */
  date: string;
  note: string;
  /** Written as given, so a row can carry text a parser cannot read. */
  amount: number | string;
}

export const WALLET_HEADERS = ['Date', 'Description', 'Amount'] as const;

export function ddmmyyyy(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function cells(rows: WalletRow[]): (string | number)[][] {
  return rows.map((r) => [ddmmyyyy(r.date), r.note, typeof r.amount === 'number' ? r.amount.toFixed(2) : r.amount]);
}

/** A CSV file in memory. `headers` can be changed to get a file with other headers. */
export function genWalletCsv(rows: WalletRow[], headers: readonly string[] = WALLET_HEADERS): Buffer {
  const lines = [headers, ...cells(rows)].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','));
  return Buffer.from(lines.join('\n') + '\n', 'utf8');
}

/** The same table as an XLSX file in memory (all cells text, like a CSV opened and saved). */
export async function genWalletXlsx(rows: WalletRow[], headers: readonly string[] = WALLET_HEADERS): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Wallet');
  sheet.addRow([...headers]);
  for (const r of cells(rows)) sheet.addRow(r);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
