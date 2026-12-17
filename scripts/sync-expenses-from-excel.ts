/**
 * Sync operational expenses (`Expense` table where `type = "expense"`) from the
 * `المصروفات` sheet in `المبيعات والمصروفات.xlsx` into the DeRoma database.
 *
 * Usage:
 *   npx tsx scripts/sync-expenses-from-excel.ts --dry-run
 *   npm run db:sync-expenses
 *   npm run db:sync-expenses -- --file="C:\path\to\file.xlsx" --sheet="المصروفات"
 *
 * NOTE — Temporarily removed record (pending client confirmation):
 *   On 2026-12-13, the following pre-existing DB expense was deleted per user
 *   instruction ("احذفه حاليا بس خليك فاكره لحد ما ابقا اتاكد من العميل بعدين")
 *   because it exists in `الخزينه.xlsx` rather than the `المصروفات` sheet:
 *     - date:           2026-09-06
 *     - type:           "expense"
 *     - title:          "صفحة انستجرام"
 *     - amount:         36860
 *     - category:       "utilities"
 *     - paymentAccount: "cash"
 *     - notes:          null
 */

import "dotenv/config";
import { execFileSync } from "node:child_process";
import path from "node:path";
import prisma from "../src/lib/prisma";

const DEFAULT_EXCEL_PATH =
  "C:\\Users\\CompuMarts\\OneDrive - Mansoura University - Main\\Desktop\\DE ROMA\\المبيعات والمصروفات.xlsx";
const DEFAULT_SHEET_NAME = "المصروفات";

interface RawExcelExpenseRow {
  rowNumber: number;
  serial: string;
  dateText: string;
  title: string;
  amount: number | string | null;
  amountText: string;
  runningTotal: number | string | null;
}

interface ParsedExpenseRow {
  rowNumber: number;
  serial: string;
  dateKey: string;
  date: Date;
  title: string;
  amount: number;
  category: string;
  runningTotal: number | null;
}

function parseCliArgs(argv: string[]) {
  let dryRun = false;
  let filePath = DEFAULT_EXCEL_PATH;
  let sheetName = DEFAULT_SHEET_NAME;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--file=")) {
      filePath = arg.slice("--file=".length).replace(/^["']|["']$/g, "");
    } else if (arg.startsWith("--sheet=")) {
      sheetName = arg.slice("--sheet=".length).replace(/^["']|["']$/g, "");
    }
  }

  return { dryRun, filePath, sheetName };
}

/**
 * Reads the Excel sheet via Windows PowerShell + Excel COM automation.
 * Attaches to an already-open Excel workbook if present (avoiding file-lock
 * errors while Microsoft Excel has the OneDrive workbook open), and always
 * reads `.Text` for date cells so US-locale serial swapping does not corrupt
 * `DD/MM/YYYY` dates.
 */
function readExcelExpensesViaCom(excelPath: string, sheetName: string): RawExcelExpenseRow[] {
  const pathB64 = Buffer.from(excelPath, "utf8").toString("base64");
  const sheetB64 = Buffer.from(sheetName, "utf8").toString("base64");

  const psScript = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$excelPath = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${pathB64}'))
$sheetName = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${sheetB64}'))
$fileName = [System.IO.Path]::GetFileName($excelPath)

$excel = $null
$wb = $null
$createdExcel = $false
$openedWb = $false

try {
    try {
        $excel = [Runtime.InteropServices.Marshal]::GetActiveObject("Excel.Application")
        foreach ($w in $excel.Workbooks) {
            if ($w.Name -eq $fileName -or $w.FullName -eq $excelPath) {
                $wb = $w
                break
            }
        }
    } catch {
        $excel = $null
    }

    if ($null -eq $wb) {
        if ($null -eq $excel) {
            $excel = New-Object -ComObject Excel.Application
            $excel.Visible = $false
            $excel.DisplayAlerts = $false
            $createdExcel = $true
        }
        $wb = $excel.Workbooks.Open($excelPath, 0, $true)
        $openedWb = $true
    }

    $ws = $null
    foreach ($s in $wb.Worksheets) {
        if ($s.Name -eq $sheetName) {
            $ws = $s
            break
        }
    }
    if ($null -eq $ws) {
        throw "Worksheet '$sheetName' was not found in '$fileName'."
    }

    $used = $ws.UsedRange
    $lastR = $used.Row + $used.Rows.Count - 1
    $rows = New-Object System.Collections.Generic.List[object]

    for ($r = 2; $r -le $lastR; $r++) {
        $serial = [string]$ws.Cells.Item($r, 1).Text
        $dateText = [string]$ws.Cells.Item($r, 2).Text
        $title = [string]$ws.Cells.Item($r, 3).Text
        $amountVal = $ws.Cells.Item($r, 4).Value2
        $amountText = [string]$ws.Cells.Item($r, 4).Text
        $runningVal = $ws.Cells.Item($r, 5).Value2

        if ($title.Trim() -eq '' -and ($null -eq $amountVal -or $amountText.Trim() -eq '')) {
            continue
        }

        $rows.Add([PSCustomObject]@{
            rowNumber    = $r
            serial       = $serial.Trim()
            dateText     = $dateText.Trim()
            title        = $title
            amount       = $amountVal
            amountText   = $amountText.Trim()
            runningTotal = $runningVal
        })
    }

    if ($rows.Count -eq 0) {
        '[]'
    } else {
        $rows | ConvertTo-Json -Depth 4 -Compress
    }
}
finally {
    if ($openedWb -and $null -ne $wb) {
        try { $wb.Close($false) } catch {}
    }
    if ($createdExcel -and $null -ne $excel) {
        try { $excel.Quit() } catch {}
    }
}
`;

  const encoded = Buffer.from(psScript, "utf16le").toString("base64");
  const stdout = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
    { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  ).trim();

  if (!stdout) {
    throw new Error(`No output returned from Excel COM reader for "${path.basename(excelPath)}".`);
  }

  const parsed = JSON.parse(stdout);
  return Array.isArray(parsed) ? parsed : [parsed];
}

function parseDmyDate(dateText: string, rowNumber: number): { year: number; month: number; day: number; key: string } {
  const cleaned = dateText.trim();

  const dmyMatch = cleaned.match(/^(\d{1,2})[/\\-](\d{1,2})[/\\-](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day
    ) {
      throw new Error(`Invalid D/M/YYYY calendar date "${cleaned}" at Excel row ${rowNumber}.`);
    }
    const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return { year, month, day, key };
  }

  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day
    ) {
      throw new Error(`Invalid YYYY-MM-DD calendar date "${cleaned}" at Excel row ${rowNumber}.`);
    }
    const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return { year, month, day, key };
  }

  throw new Error(`Unrecognized date format "${cleaned}" at Excel row ${rowNumber}. Expected D/M/YYYY.`);
}

function inferExpenseCategory(title: string): string {
  // Check shipping before packaging so "شحن فاتوره مستلزمات التغليف" maps to shipping_ops.
  if (/شحن/i.test(title)) return "shipping_ops";
  if (/اسبونسر|اعلان|إعلان|تسويق|ممول/i.test(title)) return "marketing";
  if (/تغليف|باكدج|اكياس|أكياس/i.test(title)) return "packaging";
  if (/راتب|مرتب|عمول/i.test(title)) return "salaries";
  if (/ايجار|إيجار|استاند|كهرب|مياه|نت|انترنت/i.test(title)) return "utilities";
  return "other";
}

function parseRows(rawRows: RawExcelExpenseRow[]): ParsedExpenseRow[] {
  if (rawRows.length === 0) {
    throw new Error("Excel sheet returned 0 non-empty expense rows.");
  }

  let currentDate: { year: number; month: number; day: number; key: string } | null = null;
  const parsedRows: ParsedExpenseRow[] = [];

  rawRows.forEach((raw, index) => {
    if (raw.dateText && raw.dateText.trim() !== "") {
      currentDate = parseDmyDate(raw.dateText, raw.rowNumber);
    } else if (!currentDate) {
      throw new Error(`Missing date on first data row (Excel row ${raw.rowNumber}).`);
    }

    const title = raw.title.trim();
    if (!title) {
      throw new Error(`Missing title at Excel row ${raw.rowNumber}.`);
    }

    const amount =
      typeof raw.amount === "number"
        ? raw.amount
        : Number(String(raw.amount ?? raw.amountText).replace(/,/g, "").trim());

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid positive amount "${raw.amount ?? raw.amountText}" at Excel row ${raw.rowNumber}.`);
    }

    const runningTotal =
      typeof raw.runningTotal === "number" && Number.isFinite(raw.runningTotal)
        ? raw.runningTotal
        : null;

    // 12:00:00Z + (index + 1)s keeps calendar date identical in UTC and Cairo (UTC+2)
    // and preserves deterministic order when UI sorts descending by `date`.
    const date = new Date(Date.UTC(currentDate.year, currentDate.month - 1, currentDate.day, 12, 0, index + 1));

    parsedRows.push({
      rowNumber: raw.rowNumber,
      serial: raw.serial,
      dateKey: currentDate.key,
      date,
      title,
      amount,
      category: inferExpenseCategory(title),
      runningTotal,
    });
  });

  const totalAmount = parsedRows.reduce((sum, r) => sum + r.amount, 0);
  const lastRunningTotal = parsedRows[parsedRows.length - 1]?.runningTotal;
  if (lastRunningTotal !== null && Math.abs(totalAmount - lastRunningTotal) >= 0.01) {
    throw new Error(
      `Integrity check failed: parsed sum (${totalAmount}) != Excel final running total (${lastRunningTotal}).`,
    );
  }

  return parsedRows;
}

function printSummary(rows: ParsedExpenseRow[]) {
  const totalAmount = rows.reduce((sum, r) => sum + r.amount, 0);
  const byDate: Record<string, { count: number; sum: number }> = {};
  const byCategory: Record<string, { count: number; sum: number }> = {};

  for (const r of rows) {
    byDate[r.dateKey] ??= { count: 0, sum: 0 };
    byDate[r.dateKey].count += 1;
    byDate[r.dateKey].sum += r.amount;

    byCategory[r.category] ??= { count: 0, sum: 0 };
    byCategory[r.category].count += 1;
    byCategory[r.category].sum += r.amount;
  }

  console.log(`\nParsed ${rows.length} expense rows | Total = ${totalAmount.toLocaleString("en-US")} EGP`);
  console.log("\nBreakdown by date:");
  for (const [dateKey, info] of Object.entries(byDate)) {
    console.log(`  - ${dateKey}: ${info.count} rows (${info.sum.toLocaleString("en-US")} EGP)`);
  }
  console.log("\nBreakdown by category:");
  for (const [cat, info] of Object.entries(byCategory)) {
    console.log(`  - ${cat}: ${info.count} rows (${info.sum.toLocaleString("en-US")} EGP)`);
  }
}

async function main() {
  const { dryRun, filePath, sheetName } = parseCliArgs(process.argv.slice(2));

  console.log("=======================================================");
  console.log(dryRun ? "DRY RUN: Sync DeRoma Expenses from Excel" : "LIVE SYNC: Sync DeRoma Expenses from Excel");
  console.log("=======================================================");
  console.log(`Excel File : ${filePath}`);
  console.log(`Sheet Name : ${sheetName}`);

  const rawRows = readExcelExpensesViaCom(filePath, sheetName);
  const parsedRows = parseRows(rawRows);
  printSummary(parsedRows);

  if (dryRun) {
    console.log("\nAll parsed rows:");
    parsedRows.forEach((r, idx) => {
      console.log(
        `  ${String(idx + 1).padStart(2, "0")}. [R${r.rowNumber}] ${r.dateKey} | ${r.category.padEnd(12)} | ${String(r.amount).padStart(6)} | ${r.title}`,
      );
    });
    console.log("\nDry run complete. No database changes were made.");
    return;
  }

  const result = await prisma.$transaction(async (tx) => {
    const beforeExpenses = await tx.expense.findMany({
      where: { type: "expense" },
      select: { amount: true },
    });
    const beforeCount = beforeExpenses.length;
    const beforeSum = beforeExpenses.reduce((sum, r) => sum + Number(r.amount), 0);

    const deleted = await tx.expense.deleteMany({
      where: { type: "expense" },
    });

    const created = await tx.expense.createMany({
      data: parsedRows.map((r) => ({
        type: "expense",
        title: r.title,
        amount: r.amount,
        category: r.category,
        paymentAccount: "cash",
        date: r.date,
        notes: null,
      })),
    });

    const preservedIncome = await tx.expense.findMany({
      where: { type: { not: "expense" } },
      select: { id: true, type: true, title: true, amount: true },
    });

    return { beforeCount, beforeSum, deletedCount: deleted.count, createdCount: created.count, preservedIncome };
  });

  const afterSum = parsedRows.reduce((sum, r) => sum + r.amount, 0);
  console.log("\nDatabase sync completed:");
  console.log(`  - Before : ${result.beforeCount} expense rows (${result.beforeSum.toLocaleString("en-US")} EGP)`);
  console.log(`  - Deleted: ${result.deletedCount} expense rows`);
  console.log(`  - Created: ${result.createdCount} expense rows (${afterSum.toLocaleString("en-US")} EGP)`);
  console.log(`  - Preserved non-expense rows (${result.preservedIncome.length}):`);
  for (const row of result.preservedIncome) {
    console.log(`      * [${row.type}] ${row.title}: ${Number(row.amount).toLocaleString("en-US")} EGP`);
  }
}

main()
  .catch((error) => {
    console.error("Sync failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
