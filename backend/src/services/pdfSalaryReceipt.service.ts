import PDFDocument from 'pdfkit';
import { env } from '../config/env';

export interface PrintableSalaryReceiptData {
  business: {
    name: string;
    phone: string;
    address: string;
  };
  payment: {
    _id: string;
    paymentId: string;
    receiptNumber: string;
    paymentType: 'salary' | 'partial' | 'advance';
    paymentMonth: string;
    status: string;
    baseAmount: number;
    overtimeBonus: number;
    deductions: number;
    netAmount: number;
    paymentMethod: string;
    paymentDate: Date;
    transactionReference?: string;
    notes?: string;
  };
  employee: {
    employeeCode: string;
    name: string;
    phone: string;
    role: string;
    salaryType: string;
  };
  financials: {
    earnedSalary: number;
    previousPayments: number;
    currentPayment: number;
    remainingBalance: number;
  };
}

function formatMoney(amount: number): string {
  return `INR ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));
}

function formatMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    cash: 'Cash',
    upi: 'UPI',
    bank_transfer: 'Bank Transfer',
    card: 'Card',
    cheque: 'Cheque',
  };
  return labels[method] ?? method;
}

function formatPaymentTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    salary: 'Monthly Salary Payout',
    partial: 'Partial Salary Installment',
    advance: 'Employee Salary Advance',
  };
  return labels[type] ?? type;
}

export async function generateSalaryReceiptPdfBuffer(
  data: PrintableSalaryReceiptData
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header Banner (Black & Yellow)
    doc.rect(0, 0, doc.page.width, 98).fill('#09090b');
    doc.rect(0, 94, doc.page.width, 4).fill('#facc15');

    doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(20).text(data.business.name, 48, 28);
    doc
      .fillColor('#d4d4d8')
      .font('Helvetica')
      .fontSize(9.5)
      .text(`${data.business.address}  |  Phone: ${data.business.phone}`, 48, 56, { width: 320 });

    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('SALARY PAYMENT VOUCHER', 360, 28, { width: 185, align: 'right' });
    doc
      .fillColor('#facc15')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(`Receipt: ${data.payment.receiptNumber}`, 360, 50, { width: 185, align: 'right' });
    doc
      .fillColor('#a1a1aa')
      .font('Helvetica')
      .fontSize(9)
      .text(`Payment ID: ${data.payment.paymentId}`, 360, 68, { width: 185, align: 'right' });

    let y = 122;

    // Two Info Columns: Employee & Payment Meta
    doc.rect(48, y, 240, 92).fill('#fafafa').stroke('#e4e4e7');
    doc.rect(306, y, 241, 92).fill('#fafafa').stroke('#e4e4e7');

    doc.fillColor('#71717a').font('Helvetica-Bold').fontSize(8.5).text('EMPLOYEE DETAILS', 60, y + 12);
    doc.fillColor('#09090b').font('Helvetica-Bold').fontSize(11).text(data.employee.name, 60, y + 28);
    doc
      .fillColor('#3f3f46')
      .font('Helvetica')
      .fontSize(9)
      .text(`Employee ID: ${data.employee.employeeCode}`, 60, y + 45)
      .text(`Phone: ${data.employee.phone}`, 60, y + 59)
      .text(
        `Role: ${data.employee.role.replace(/_/g, ' ').toUpperCase()} (${data.employee.salaryType})`,
        60,
        y + 73
      );

    doc.fillColor('#71717a').font('Helvetica-Bold').fontSize(8.5).text('PAYOUT DETAILS', 318, y + 12);
    doc
      .fillColor('#09090b')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(formatPaymentTypeLabel(data.payment.paymentType), 318, y + 28);
    doc
      .fillColor('#3f3f46')
      .font('Helvetica')
      .fontSize(9)
      .text(`Salary Month: ${data.payment.paymentMonth}`, 318, y + 45)
      .text(`Payment Date: ${formatDate(data.payment.paymentDate)}`, 318, y + 59)
      .text(`Method: ${formatMethodLabel(data.payment.paymentMethod)}`, 318, y + 73);

    y += 114;

    if (data.payment.transactionReference) {
      doc
        .fillColor('#52525b')
        .font('Helvetica')
        .fontSize(9)
        .text(`Transaction Reference: ${data.payment.transactionReference}`, 48, y);
      y += 20;
    }

    // Breakdown Table
    doc.rect(48, y, 499, 26).fill('#18181b');
    doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(9.5).text('DESCRIPTION', 60, y + 8);
    doc
      .fillColor('#facc15')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('AMOUNT', 400, y + 8, { width: 135, align: 'right' });

    y += 26;

    const rows: Array<{ label: string; value: string; highlight?: boolean }> = [
      { label: 'Base Payout Amount', value: formatMoney(data.payment.baseAmount) },
      { label: 'Overtime / Bonus Included', value: formatMoney(data.payment.overtimeBonus) },
      { label: 'Deductions Withheld', value: `- ${formatMoney(data.payment.deductions)}` },
      {
        label: 'Net Amount Paid (This Voucher)',
        value: formatMoney(data.payment.netAmount),
        highlight: true,
      },
    ];

    for (const row of rows) {
      doc
        .rect(48, y, 499, 26)
        .fill(row.highlight ? '#fef9c3' : '#ffffff')
        .stroke('#e4e4e7');
      doc
        .fillColor('#09090b')
        .font(row.highlight ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(9.5)
        .text(row.label, 60, y + 8);
      doc
        .fillColor('#09090b')
        .font(row.highlight ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(9.5)
        .text(row.value, 400, y + 8, { width: 135, align: 'right' });
      y += 26;
    }

    y += 18;

    // Month Ledger Summary Box
    doc.rect(48, y, 499, 76).fill('#09090b');
    doc
      .fillColor('#facc15')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`PAYROLL LEDGER SUMMARY (${data.payment.paymentMonth})`, 60, y + 12);

    doc.fillColor('#d4d4d8').font('Helvetica').fontSize(9);
    doc.text('Monthly Earned Salary:', 60, y + 32);
    doc.text(formatMoney(data.financials.earnedSalary), 200, y + 32);

    doc.text('Previous Paid:', 60, y + 48);
    doc.text(formatMoney(data.financials.previousPayments), 200, y + 48);

    doc.text('This Payout:', 318, y + 32);
    doc.fillColor('#ffffff').font('Helvetica-Bold').text(formatMoney(data.financials.currentPayment), 425, y + 32, { width: 110, align: 'right' });

    doc.fillColor('#d4d4d8').font('Helvetica').text('Remaining Balance:', 318, y + 48);
    doc
      .fillColor('#facc15')
      .font('Helvetica-Bold')
      .text(formatMoney(data.financials.remainingBalance), 425, y + 48, { width: 110, align: 'right' });

    y += 96;

    if (data.payment.notes) {
      doc.fillColor('#71717a').font('Helvetica-Bold').fontSize(8.5).text('NOTES', 48, y);
      doc.fillColor('#3f3f46').font('Helvetica').fontSize(9).text(data.payment.notes, 48, y + 14, { width: 499 });
      y += 44;
    }

    doc
      .fillColor('#71717a')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Generated by ${env.BUSINESS_NAME || data.business.name} • Status: ${data.payment.status.toUpperCase()}`,
        48,
        doc.page.height - 64,
        { align: 'center', width: 499 }
      );

    doc.end();
  });
}
