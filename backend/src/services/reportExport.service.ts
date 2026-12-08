import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { env } from '../config/env';
import { formatIstDateLabel, getIstCalendarParts } from '../utils/istDate';
import { roundCurrency } from '../utils/money';
import type { FinancialReportQuery } from '../validations/report.validation';
import { getExportTransactions, getFinancialOverviewReport } from './report.service';

function formatMoney(amount: number): string {
  return `INR ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function styleExcelHeaderRow(row: ExcelJS.Row): void {
  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF09090B' },
    };
    cell.font = {
      color: { argb: 'FFFACC15' },
      bold: true,
      size: 11,
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
  row.height = 24;
}

function drawPdfHeader(doc: PDFKit.PDFDocument, title: string, subtitle: string): number {
  doc.rect(0, 0, doc.page.width, 92).fill('#09090b');
  doc.rect(0, 88, doc.page.width, 4).fill('#facc15');

  doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(18).text(env.BUSINESS_NAME, 44, 24);
  doc
    .fillColor('#d4d4d8')
    .font('Helvetica')
    .fontSize(9)
    .text(`${env.BUSINESS_ADDRESS} | ${env.BUSINESS_PHONE}`, 44, 50, { width: 300 });

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(title, 340, 24, { width: 210, align: 'right' });
  doc
    .fillColor('#facc15')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text(subtitle, 340, 44, { width: 210, align: 'right' });
  doc
    .fillColor('#a1a1aa')
    .font('Helvetica')
    .fontSize(8.5)
    .text(`Timezone: Asia/Kolkata | Generated: ${formatIstDateLabel(new Date())}`, 340, 62, {
      width: 210,
      align: 'right',
    });

  return 112;
}

function drawPdfSummaryTable(
  doc: PDFKit.PDFDocument,
  startY: number,
  heading: string,
  rows: Array<{ label: string; value: string; highlight?: boolean }>
): number {
  let y = startY;
  doc.fillColor('#09090b').font('Helvetica-Bold').fontSize(11).text(heading, 44, y);
  y += 16;

  for (const row of rows) {
    doc
      .rect(44, y, 507, 22)
      .fill(row.highlight ? '#fef9c3' : '#fafafa')
      .stroke('#e4e4e7');
    doc
      .fillColor('#18181b')
      .font(row.highlight ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(9.5)
      .text(row.label, 54, y + 6);
    doc
      .fillColor('#09090b')
      .font(row.highlight ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(9.5)
      .text(row.value, 360, y + 6, { width: 180, align: 'right' });
    y += 22;
  }

  return y + 14;
}

export async function generateMonthlyReportPdf(month?: string): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const targetMonth = month || getIstCalendarParts().monthStr;
  const targetYear = Number(targetMonth.split('-')[0]);
  const data = await getFinancialOverviewReport({
    preset: 'this_month',
    month: targetMonth,
    year: targetYear,
  });

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = drawPdfHeader(doc, 'MONTHLY FINANCIAL REPORT', `Month: ${targetMonth}`);

    const pl = data.monthlyReport.profitAndLoss;
    y = drawPdfSummaryTable(doc, y, 'Monthly Profit & Loss Statement', [
      { label: 'Actual Customer Payments Received (Net of Refunds)', value: formatMoney(pl.income) },
      { label: 'Operating Business Expenses (Excluding Salaries)', value: formatMoney(pl.operatingExpenses) },
      { label: 'Employee Salary Expenses (Actual Paid)', value: formatMoney(pl.salaryExpenses) },
      { label: 'Total Business Expenses (No Double-Count)', value: formatMoney(pl.totalExpenses) },
      {
        label: `Net Profit / Loss (Margin: ${pl.profitMarginPercent}%)`,
        value: formatMoney(pl.netProfit),
        highlight: true,
      },
    ]);

    y = drawPdfSummaryTable(
      doc,
      y,
      'Receivables & Payroll Position',
      [
        {
          label: `Pending Customer Balances (${data.customerPendingReport.customersCount} customer(s))`,
          value: formatMoney(data.customerPendingReport.totalPending),
        },
        {
          label: 'Pending Employee Salaries',
          value: formatMoney(data.dashboard.pendingEmployeeSalaries),
        },
      ]
    );

    if (data.charts.expenseCategoryBreakdown.length > 0) {
      y = drawPdfSummaryTable(
        doc,
        y,
        'Expense Breakdown by Category',
        data.charts.expenseCategoryBreakdown.slice(0, 8).map((c) => ({
          label: `${c.categoryName} (${c.count} entry)`,
          value: `${formatMoney(c.amount)} (${c.percentage}%)`,
        }))
      );
    }

    if (data.charts.paymentMethodBreakdown.length > 0 && y < 680) {
      y = drawPdfSummaryTable(
        doc,
        y,
        'Income by Payment Method',
        data.charts.paymentMethodBreakdown.map((m) => ({
          label: `${m.paymentMethod.toUpperCase()} (${m.count} payment(s))`,
          value: `${formatMoney(m.amount)} (${m.percentage}%)`,
        }))
      );
    }

    doc.end();
  });

  return {
    buffer,
    fileName: `financial-report-${targetMonth}.pdf`,
  };
}

export async function generateYearlyReportPdf(year?: number): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const targetYear = year || getIstCalendarParts().year;
  const data = await getFinancialOverviewReport({
    preset: 'this_year',
    year: targetYear,
  });

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = drawPdfHeader(doc, 'YEARLY FINANCIAL REPORT', `Fiscal Year: ${targetYear}`);

    const pl = data.yearlyReport.profitAndLoss;
    y = drawPdfSummaryTable(doc, y, `Annual Profit & Loss (${targetYear})`, [
      { label: 'Total Income Received', value: formatMoney(pl.income) },
      { label: 'Operating Business Expenses', value: formatMoney(pl.operatingExpenses) },
      { label: 'Employee Salary Expenses', value: formatMoney(pl.salaryExpenses) },
      { label: 'Total Expenses (No Double-Count)', value: formatMoney(pl.totalExpenses) },
      {
        label: `Annual Net Profit (Margin: ${pl.profitMarginPercent}%)`,
        value: formatMoney(pl.netProfit),
        highlight: true,
      },
    ]);

    // 12-Month Breakdown Table
    doc.fillColor('#09090b').font('Helvetica-Bold').fontSize(11).text('Month-by-Month Breakdown', 44, y);
    y += 16;
    doc.rect(44, y, 507, 20).fill('#18181b');
    doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(8.5);
    doc.text('MONTH', 52, y + 6);
    doc.text('INCOME', 135, y + 6, { width: 90, align: 'right' });
    doc.text('OP EXP', 230, y + 6, { width: 90, align: 'right' });
    doc.text('SALARIES', 325, y + 6, { width: 90, align: 'right' });
    doc.text('NET PROFIT', 425, y + 6, { width: 118, align: 'right' });
    y += 20;

    for (const row of data.yearlyReport.monthlyBreakdown) {
      doc.rect(44, y, 507, 19).fill('#ffffff').stroke('#e4e4e7');
      doc.fillColor('#09090b').font('Helvetica').fontSize(8.5);
      doc.text(row.monthKey, 52, y + 5);
      doc.text(formatMoney(row.income), 135, y + 5, { width: 90, align: 'right' });
      doc.text(formatMoney(row.operatingExpenses), 230, y + 5, { width: 90, align: 'right' });
      doc.text(formatMoney(row.salaryExpenses), 325, y + 5, { width: 90, align: 'right' });
      doc
        .font('Helvetica-Bold')
        .text(formatMoney(row.profit), 425, y + 5, { width: 118, align: 'right' });
      y += 19;
    }

    y += 14;
    if (y > 650) {
      doc.addPage();
      y = 48;
    }

    y = drawPdfSummaryTable(
      doc,
      y,
      'Multi-Year Business Comparison',
      data.yearlyReport.yearlyComparison.map((comp) => ({
        label: `Year ${comp.year} (${comp.repairJobsCount} jobs | Inc: ${formatMoney(comp.income)})`,
        value: `Net Profit: ${formatMoney(comp.netProfit)}`,
      }))
    );

    doc.end();
  });

  return {
    buffer,
    fileName: `yearly-financial-report-${targetYear}.pdf`,
  };
}

export async function generateIncomeExcelBuffer(query: FinancialReportQuery): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const { range, incomeRows } = await getExportTransactions(query);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = env.BUSINESS_NAME;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Income Report');
  sheet.columns = [
    { header: 'Receipt No', key: 'receiptNumber', width: 16 },
    { header: 'Payment ID', key: 'paymentId', width: 14 },
    { header: 'Date (IST)', key: 'dateIst', width: 14 },
    { header: 'Customer', key: 'customer', width: 24 },
    { header: 'Work ID', key: 'workNumber', width: 14 },
    { header: 'Entry Type', key: 'entryType', width: 14 },
    { header: 'Method', key: 'paymentMethod', width: 16 },
    { header: 'Net Amount (INR)', key: 'amount', width: 18 },
    { header: 'Notes', key: 'notes', width: 28 },
  ];
  styleExcelHeaderRow(sheet.getRow(1));

  let totalNetIncome = 0;
  for (const row of incomeRows) {
    const cust =
      typeof row.customerId === 'object' && row.customerId !== null
        ? (row.customerId as unknown as { name: string })
        : null;
    const work =
      typeof row.workId === 'object' && row.workId !== null
        ? (row.workId as unknown as { workNumber: string })
        : null;
    const amt = roundCurrency(row.signedAmount ?? row.amount);
    totalNetIncome = roundCurrency(totalNetIncome + amt);

    sheet.addRow({
      receiptNumber: row.receiptNumber,
      paymentId: row.paymentId,
      dateIst: formatIstDateLabel(new Date(row.paymentDate)),
      customer: cust?.name ?? 'General Income',
      workNumber: work?.workNumber ?? '—',
      entryType: row.entryType,
      paymentMethod: row.paymentMethod,
      amount: amt,
      notes: row.notes ?? '',
    });
  }

  const totalRow = sheet.addRow({
    receiptNumber: 'TOTAL',
    paymentId: `${incomeRows.length} entries`,
    dateIst: range.label,
    amount: totalNetIncome,
  });
  totalRow.font = { bold: true };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    fileName: `income-report-${range.startLabel}-to-${range.endLabel}.xlsx`,
  };
}

export async function generateExpenseExcelBuffer(query: FinancialReportQuery): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const { range, operatingExpenseRows, salaryPaymentRows } = await getExportTransactions(query);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = env.BUSINESS_NAME;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Expense Report');
  sheet.columns = [
    { header: 'Ref ID', key: 'refId', width: 16 },
    { header: 'Type', key: 'type', width: 18 },
    { header: 'Category', key: 'category', width: 24 },
    { header: 'Title / Payee', key: 'title', width: 32 },
    { header: 'Date (IST)', key: 'dateIst', width: 14 },
    { header: 'Method', key: 'method', width: 15 },
    { header: 'Related Work', key: 'work', width: 14 },
    { header: 'Amount (INR)', key: 'amount', width: 16 },
  ];
  styleExcelHeaderRow(sheet.getRow(1));

  let totalAll = 0;

  for (const exp of operatingExpenseRows) {
    const work =
      typeof exp.workId === 'object' && exp.workId !== null
        ? (exp.workId as unknown as { workNumber: string })
        : null;
    totalAll = roundCurrency(totalAll + exp.amount);
    sheet.addRow({
      refId: exp.expenseId,
      type: 'Operating Expense',
      category: exp.categoryName,
      title: exp.title,
      dateIst: formatIstDateLabel(new Date(exp.expenseDate)),
      method: exp.paymentMethod,
      work: work?.workNumber ?? '—',
      amount: exp.amount,
    });
  }

  // Include active salary payouts ONCE (non-duplicated)
  for (const pay of salaryPaymentRows) {
    const emp =
      typeof pay.employeeId === 'object' && pay.employeeId !== null
        ? (pay.employeeId as unknown as { employeeCode: string; name: string })
        : null;
    totalAll = roundCurrency(totalAll + pay.netAmount);
    sheet.addRow({
      refId: pay.paymentId,
      type: `Salary (${pay.paymentType})`,
      category: 'Employee salaries',
      title: `${emp?.name ?? 'Employee'} (${pay.paymentMonth})`,
      dateIst: formatIstDateLabel(new Date(pay.paymentDate)),
      method: pay.paymentMethod,
      work: '—',
      amount: pay.netAmount,
    });
  }

  const totalRow = sheet.addRow({
    refId: 'TOTAL',
    type: 'No Double-Count',
    title: range.label,
    amount: totalAll,
  });
  totalRow.font = { bold: true };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    fileName: `expense-report-${range.startLabel}-to-${range.endLabel}.xlsx`,
  };
}

export async function generateSalaryExcelBuffer(query: FinancialReportQuery): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const { range, salaryReport, salaryPaymentRows } = await getExportTransactions(query);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = env.BUSINESS_NAME;
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Employee Salary Summary');
  summarySheet.columns = [
    { header: 'Employee ID', key: 'code', width: 14 },
    { header: 'Employee Name', key: 'name', width: 24 },
    { header: 'Role', key: 'role', width: 18 },
    { header: 'Salary Type', key: 'salaryType', width: 14 },
    { header: 'Salary Earned (INR)', key: 'earned', width: 20 },
    { header: 'Salary Paid (INR)', key: 'paid', width: 20 },
    { header: 'Advance Payments (INR)', key: 'advances', width: 22 },
    { header: 'Pending Salary (INR)', key: 'pending', width: 20 },
  ];
  styleExcelHeaderRow(summarySheet.getRow(1));

  for (const row of salaryReport.items) {
    summarySheet.addRow({
      code: row.employeeCode,
      name: row.name,
      role: row.role,
      salaryType: row.salaryType,
      earned: row.salaryEarned,
      paid: row.salaryPaid,
      advances: row.advancePayments,
      pending: row.pendingSalary,
    });
  }

  const totRow = summarySheet.addRow({
    code: 'TOTAL',
    name: range.label,
    earned: salaryReport.totalEarned,
    paid: salaryReport.totalPaid,
    advances: salaryReport.totalAdvances,
    pending: salaryReport.totalPending,
  });
  totRow.font = { bold: true };

  const voucherSheet = workbook.addWorksheet('Salary Vouchers');
  voucherSheet.columns = [
    { header: 'Voucher No', key: 'receipt', width: 14 },
    { header: 'Payment ID', key: 'paymentId', width: 14 },
    { header: 'Employee', key: 'employee', width: 24 },
    { header: 'Month', key: 'month', width: 12 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Date (IST)', key: 'date', width: 14 },
    { header: 'Method', key: 'method', width: 14 },
    { header: 'Net Amount (INR)', key: 'amount', width: 18 },
  ];
  styleExcelHeaderRow(voucherSheet.getRow(1));

  for (const pay of salaryPaymentRows) {
    const emp =
      typeof pay.employeeId === 'object' && pay.employeeId !== null
        ? (pay.employeeId as unknown as { name: string })
        : null;
    voucherSheet.addRow({
      receipt: pay.receiptNumber || pay.paymentId,
      paymentId: pay.paymentId,
      employee: emp?.name ?? 'Employee',
      month: pay.paymentMonth,
      type: pay.paymentType,
      date: formatIstDateLabel(new Date(pay.paymentDate)),
      method: pay.paymentMethod,
      amount: pay.netAmount,
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    fileName: `salary-report-${range.startLabel}-to-${range.endLabel}.xlsx`,
  };
}

export async function generateCustomerPendingExcelBuffer(): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const { range, customerPending } = await getExportTransactions({ preset: 'this_month' });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = env.BUSINESS_NAME;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Customer Pending Report');
  sheet.columns = [
    { header: 'Customer ID', key: 'code', width: 14 },
    { header: 'Customer Name', key: 'name', width: 26 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Location', key: 'location', width: 20 },
    { header: 'Repair Jobs', key: 'worksCount', width: 12 },
    { header: 'Total Bill (INR)', key: 'totalBill', width: 18 },
    { header: 'Payments Received (INR)', key: 'totalReceived', width: 22 },
    { header: 'Pending Amount (INR)', key: 'pending', width: 20 },
  ];
  styleExcelHeaderRow(sheet.getRow(1));

  for (const cust of customerPending.items) {
    sheet.addRow({
      code: cust.customerCode,
      name: cust.name,
      phone: cust.phone,
      location: cust.location,
      worksCount: cust.worksCount,
      totalBill: cust.totalBill,
      totalReceived: cust.totalPaymentsReceived,
      pending: cust.pendingAmount,
    });
  }

  const totRow = sheet.addRow({
    code: 'TOTAL',
    name: `${customerPending.customersCount} pending customer(s)`,
    totalBill: customerPending.totalBilled,
    totalReceived: customerPending.totalReceived,
    pending: customerPending.totalPending,
  });
  totRow.font = { bold: true };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    fileName: `customer-pending-report-${range.startLabel}.xlsx`,
  };
}
