import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import QRCode from 'qrcode';
import { createPixCode } from '../../../../shared/pix.mjs';
import { formatAmount, formatDate, monthLabel, receivableStatuses } from './format';

const money = cents => formatAmount(cents).replace(/\s/g, ' ');

const invoiceLabel = invoice => `${invoice.cardName} · ${formatDate(invoice.dueDate)}${invoice.isProjected ? ' (prevista)' : ''}`;

function groupedRows(invoices, rows, columns) {
    return invoices.flatMap(invoice => {
        const entries = rows(invoice);
        return entries.length ? [[{
            content: invoiceLabel(invoice), colSpan: columns,
            styles: { fillColor: [234, 240, 252], fontStyle: 'bold' }
        }], ...entries] : [];
    });
}

export async function createReceivablePdf({ invoice, cardName, person, entryTypes, settings, consolidation }) {
    const doc = new jsPDF();
    const accent = [11, 33, 75];
    doc.setFillColor(247, 113, 0);
    doc.rect(0, 0, 210, 3, 'F');

    doc.setProperties({ title: `${settings.title} · ${person.name}` });
    doc.setTextColor(...accent);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    const title = doc.splitTextToSize(settings.title, 182);
    doc.text(title, 14, 20);
    const headerY = 20 + title.length * 9;
    doc.setTextColor(24, 48, 51);
    doc.setFontSize(12);

    const header = doc.splitTextToSize(`${person.name} · ${consolidation ? 'Cobrança consolidada' : cardName}`, 182);
    doc.text(header, 14, headerY);
    const metadataY = headerY + header.length * 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const metadata = consolidation
        ? `Vencimentos ${consolidation.includeOverdue ? 'até ' : 'de '}${monthLabel(consolidation.month)}`
        : `Vencimento ${formatDate(invoice.dueDate)}${invoice.isProjected ? ' · Fatura prevista' : invoice.reviewedAt ? '' : ' · Fatura em conferência'}`;
    doc.text(metadata, 14, metadataY);

    autoTable(doc, {
        startY: metadataY + 5,
        head: [['Total', 'Recebido', person.balanceCents < 0 ? 'Crédito' : 'Saldo a receber', 'Situação']],
        body: [[money(person.totalCents), money(person.receivedCents), money(Math.abs(person.balanceCents)),
            receivableStatuses[person.status]]],
        headStyles: { fillColor: accent },
        styles: { fontSize: 9 }
    });

    if (consolidation) {
        autoTable(doc, {
            startY: doc.lastAutoTable.finalY + 8,
            head: [['Cartão e vencimento', 'Total', 'Recebido', 'Saldo a receber']],
            body: consolidation.invoices.map(item => [
                invoiceLabel(item), money(item.totalCents), money(item.receivedCents), money(item.balanceCents)
            ]),
            headStyles: { fillColor: accent },
            styles: { fontSize: 9 }
        });
    }

    if (settings.showEntries) {
        const entryRows = group => group.entries.map(entry => [
            entry.description, formatDate(entry.transactionDate), entryTypes[entry.type],
            entry.installmentQuantity ? `${entry.installmentNumber}/${entry.installmentQuantity}` : '—',
            money(entry.amountCents)
        ]);
        autoTable(doc, {
            startY: doc.lastAutoTable.finalY + 8,
            head: [['Lançamento', 'Data', 'Tipo', 'Parcela', 'Valor']],
            body: consolidation ? groupedRows(consolidation.invoices, entryRows, 5) : entryRows(person),
            headStyles: { fillColor: accent },
            columnStyles: { 0: { cellWidth: 79 }, 4: { halign: 'right' } }
        });
    }

    if (settings.showReceipts) {
        const receiptRows = group => group.receipts.filter(receipt => !receipt.canceledAt).map(receipt => [
            formatDate(receipt.receivedDate), money(receipt.amountCents)
        ]);
        const rows = consolidation ? groupedRows(consolidation.invoices, receiptRows, 2) : receiptRows(person);
        autoTable(doc, {
            startY: doc.lastAutoTable.finalY + 8,
            head: [['Recebimentos registrados', 'Valor']],
            body: rows.length ? rows : [['Nenhum recebimento registrado', '—']],
            headStyles: { fillColor: accent },
            columnStyles: { 1: { halign: 'right' } }
        });
    }

    let y = doc.lastAutoTable.finalY + 10;
    const pix = createPixCode(settings, person.balanceCents);
    if (pix) {
        if (y + 64 > 280) { doc.addPage(); y = 18; }
        const image = await QRCode.toDataURL(pix.payload, { width: 380, margin: 4, errorCorrectionLevel: 'M' });
        doc.setTextColor(...accent);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text('Pague com Pix', 14, y);
        doc.addImage(image, 'PNG', 14, y + 3, 38, 38);
        doc.setFontSize(10);
        doc.text('Chave Pix para pagamento manual', 14, y + 47);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        const keyLines = doc.splitTextToSize(pix.key, 182);
        doc.text(keyLines, 14, y + 53);
        y += 55 + keyLines.length * 5;
    }

    if (settings.message) {
        doc.setTextColor(...accent);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        const lines = doc.splitTextToSize(settings.message, 182);
        if (y + (lines.length * 5) > 280) { doc.addPage(); y = 18; }
        doc.text(lines, 14, y);
    }

    return doc;
}

export async function downloadReceivablePdf(data) {
    const name = data.person.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const doc = await createReceivablePdf(data);
    const period = data.consolidation ? `consolidado-${data.consolidation.month}` : data.invoice.dueDate;
    doc.save(`demonstrativo-${name || 'responsavel'}-${period}.pdf`);
}
