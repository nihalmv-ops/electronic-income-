import PDFDocument from 'pdfkit';
import { env } from '../config/env';

export interface PrintableReceiptData {
  business: {
    name: string;
    phone: string;
    address: string;
  };
  payment: {
    _id: string;
    paymentId: string;
    receiptNumber: string;
    entryType: string;
    status: string;
    amount: number;
    signedAmount: number;
    refundedAmount: number;
    paymentMethod: string;
    category: string;
    paymentDate: Date;
    transactionReference?: string;
    notes?: string;
  };
  customer: {
    customerId: string;
    name: string;
    phone: string;
    address: string;
    location?: string;
  } | null;
  work: {
    workNumber: string;
    title: string;
    locationAddress: string;
    status: string;
    paymentStatus: string;
  } | null;
  financials: {
    totalBill: number;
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

function formatReceiptDate(date: Date): string {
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

export async function generateReceiptPdfBuffer(data: PrintableReceiptData): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const isRefund = data.payment.entryType === 'refund';

    // Header Banner (Black & Yellow)
    doc.rect(0, 0, doc.page.width, 98).fill('#09090b');
    doc.rect(0, 94, doc.page.width, 4).fill('#facc15');

    doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(20).text(data.business.name, 48, 28);
    doc
      .fillColor('#d4d4d8')
      .font('Helvetica')
      .fontSize(9.5)
      .text(`${data.business.address}  |  Phone: ${data.business.phone}`, 48, 56);

    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(isRefund ? 'REFUND RECEIPT' : 'PAYMENT RECEIPT', 48, 30, {
        align: 'right',
        width: doc.page.width - 96,
      });
    doc
      .fillColor('#facc15')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(data.payment.receiptNumber, 48, 52, {
        align: 'right',
        width: doc.page.width - 96,
      });

    // Receipt Metadata Row
    let y = 122;
    doc.fillColor('#18181b').font('Helvetica-Bold').fontSize(10);
    doc.text('Payment ID:', 48, y);
    doc.font('Helvetica').text(data.payment.paymentId, 130, y);

    doc.font('Helvetica-Bold').text('Payment Date:', 320, y);
    doc.font('Helvetica').text(formatReceiptDate(data.payment.paymentDate), 410, y);

    y += 18;
    doc.font('Helvetica-Bold').text('Payment Method:', 48, y);
    doc.font('Helvetica').text(formatMethodLabel(data.payment.paymentMethod), 145, y);

    doc.font('Helvetica-Bold').text('Reference:', 320, y);
    doc.font('Helvetica').text(data.payment.transactionReference || 'N/A', 410, y);

    // Customer & Work Boxes
    y += 30;
    const boxWidth = (doc.page.width - 96 - 16) / 2;

    doc.roundedRect(48, y, boxWidth, 96, 6).fillAndStroke('#fafafa', '#e4e4e7');
    doc.roundedRect(48 + boxWidth + 16, y, boxWidth, 96, 6).fillAndStroke('#fafafa', '#e4e4e7');

    doc.fillColor('#71717a').font('Helvetica-Bold').fontSize(8.5).text('CUSTOMER DETAILS', 60, y + 12);
    doc.fillColor('#09090b').font('Helvetica-Bold').fontSize(10.5);
    doc.text(data.customer?.name || 'Walk-in / General Customer', 60, y + 28, {
      width: boxWidth - 24,
    });
    doc.font('Helvetica').fontSize(9).fillColor('#3f3f46');
    doc.text(`ID: ${data.customer?.customerId || 'N/A'}  |  Phone: ${data.customer?.phone || 'N/A'}`, 60, y + 46, {
      width: boxWidth - 24,
    });
    doc.text(
      `${data.customer?.address || ''}${data.customer?.location ? ` (${data.customer.location})` : ''}`,
      60,
      y + 62,
      { width: boxWidth - 24 }
    );

    const rightX = 48 + boxWidth + 28;
    doc.fillColor('#71717a').font('Helvetica-Bold').fontSize(8.5).text('REPAIR WORK DETAILS', rightX, y + 12);
    doc.fillColor('#09090b').font('Helvetica-Bold').fontSize(10.5);
    doc.text(
      data.work ? `${data.work.workNumber} - ${data.work.title}` : 'General Service / Advance Payment',
      rightX,
      y + 28,
      { width: boxWidth - 24 }
    );
    doc.font('Helvetica').fontSize(9).fillColor('#3f3f46');
    if (data.work) {
      doc.text(`Location: ${data.work.locationAddress}`, rightX, y + 60, {
        width: boxWidth - 24,
      });
    } else {
      doc.text(`Category: ${data.payment.category.replace(/_/g, ' ')}`, rightX, y + 60, {
        width: boxWidth - 24,
      });
    }

    // Financial Summary Table
    y += 122;
    doc.rect(48, y, doc.page.width - 96, 26).fill('#18181b');
    doc.fillColor('#facc15').font('Helvetica-Bold').fontSize(9.5);
    doc.text('FINANCIAL SUMMARY', 60, y + 8);
    doc.text('AMOUNT', 48, y + 8, { align: 'right', width: doc.page.width - 108 });

    const rows: Array<{ label: string; value: string; highlight?: boolean }> = [
      { label: 'Total Repair Bill', value: formatMoney(data.financials.totalBill) },
      { label: 'Previous Payments Received', value: formatMoney(data.financials.previousPayments) },
      {
        label: isRefund ? 'Current Refund Amount' : 'Current Payment Received',
        value: `${isRefund ? '-' : ''}${formatMoney(data.financials.currentPayment)}`,
        highlight: true,
      },
      { label: 'Remaining Outstanding Balance', value: formatMoney(data.financials.remainingBalance) },
    ];

    y += 26;
    for (const row of rows) {
      doc
        .rect(48, y, doc.page.width - 96, 28)
        .fillAndStroke(row.highlight ? '#fef9c3' : '#ffffff', '#e4e4e7');
      doc
        .fillColor('#09090b')
        .font(row.highlight ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(10)
        .text(row.label, 60, y + 9);
      doc
        .font('Helvetica-Bold')
        .text(row.value, 48, y + 9, { align: 'right', width: doc.page.width - 108 });
      y += 28;
    }

    if (data.payment.notes) {
      y += 20;
      doc.fillColor('#71717a').font('Helvetica-Bold').fontSize(9).text('NOTES:', 48, y);
      doc.fillColor('#27272a').font('Helvetica').fontSize(9.5).text(data.payment.notes, 48, y + 14, {
        width: doc.page.width - 96,
      });
    }

    // Footer
    const footerY = doc.page.height - 90;
    doc.moveTo(48, footerY).lineTo(doc.page.width - 48, footerY).stroke('#e4e4e7');
    doc
      .fillColor('#71717a')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Generated by ${env.BUSINESS_NAME} • Official Electronic Service Receipt`,
        48,
        footerY + 14
      );
    doc
      .fillColor('#18181b')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Authorized Signature', 48, footerY + 14, {
        align: 'right',
        width: doc.page.width - 96,
      });

    doc.end();
  });
}
