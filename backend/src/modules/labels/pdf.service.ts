import PDFDocument from 'pdfkit';

import { env } from '../../config/env';
import { encodeQrMatrix, QR_QUIET_ZONE_MODULES } from './qr-code';

type LabelLike = {
  id: string;
  type?: string | null;
  productName?: string | null;
  brand?: string | null;
  supplier?: string | null;
  batch?: string | null;
  conservationMode?: string | null;
  openedAt?: Date | string | null;
  expiresAt?: Date | string | null;
  quantity?: string | null;
  responsibleName?: string | null;
  observations?: string | null;
  extraData?: string | Record<string, unknown> | null;
  status?: string | null;
};

type LabelRow = { label: string; value: string };

const MILLIMETER_IN_POINTS = 72 / 25.4;
const TOMATE_LABEL_WIDTH = 80 * MILLIMETER_IN_POINTS;
const TOMATE_LABEL_HEIGHT = 50 * MILLIMETER_IN_POINTS;

function brDate(value?: Date | string | null) {
  if (!value) return '';
  if (typeof value === 'string') {
    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function brDateTime(value?: Date | string | null) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function labelDateTitle(type?: string | null) {
  const names: Record<string, string> = {
    PRODUTO_ABERTO: 'Data de abertura',
    PRODUCAO: 'Produção',
    DESCONGELAMENTO_DESSALGUE: 'Início',
    ARMAZENAMENTO_CARNES: 'Recebimento',
    REEMBALAGEM: 'Reembalagem',
    AMOSTRAS: 'Coleta',
    NAO_CONFORME: 'Identificação',
    PRODUTO_QUIMICO: 'Preparo',
  };
  return names[type || ''] || 'Data';
}

function labelTypeName(type?: string | null) {
  const names: Record<string, string> = {
    PRODUTO_ABERTO: 'Produto aberto',
    PRODUCAO: 'Produção',
    DESCONGELAMENTO_DESSALGUE: 'Descongelamento / dessalgue',
    ARMAZENAMENTO_CARNES: 'Armazenamento de perecíveis',
    REEMBALAGEM: 'Reembalagem',
    AMOSTRAS: 'Amostra',
    NAO_CONFORME: 'Não conforme',
    PRODUTO_QUIMICO: 'Produto químico',
  };
  return names[type || ''] || type || 'Etiqueta';
}

function conservationName(mode?: string | null) {
  const names: Record<string, string> = {
    AMBIENTE: 'Ambiente',
    REFRIGERADO: 'Refrigerado',
    CONGELADO: 'Congelado',
  };
  return names[mode || ''] || mode || '';
}

function normalizeExtraData(extraData?: string | Record<string, unknown> | null) {
  if (!extraData) return {} as Record<string, unknown>;
  if (typeof extraData === 'object') return extraData;
  try {
    const parsed = JSON.parse(extraData);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function asText(value: unknown) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.filter(Boolean).join(', ');
  return String(value).trim();
}

function dateAndTime(date: unknown, time: unknown) {
  return [brDate(asText(date)), asText(time)].filter(Boolean).join(' ');
}

function temperature(value: unknown) {
  const raw = asText(value);
  return raw ? `${raw.replace(/\s*°?C$/i, '')} °C` : '';
}

function collectRows(label: LabelLike) {
  const extra = normalizeExtraData(label.extraData);
  const rows: LabelRow[] = [];
  const seen = new Set<string>();
  const push = (rowLabel: string, value: unknown) => {
    const normalized = asText(value);
    if (!normalized || normalized === '—') return;
    const key = `${rowLabel.toLowerCase()}|${normalized.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ label: rowLabel, value: normalized });
  };

  if (label.type === 'NAO_CONFORME') {
    push('Motivo', [asText(extra.nonConformityReasons), asText(extra.otherNonConformity)].filter(Boolean).join(', '));
    push('Ação', extra.actionTaken);
    push('Identificação', asText(extra.identificationDate) ? brDate(asText(extra.identificationDate)) : brDateTime(label.openedAt));
    push('Responsável', label.responsibleName);
    push('Observações', label.observations);
    push('Lote', label.batch);
    push('Quantidade', label.quantity);
    return rows;
  }

  if (label.type === 'AMOSTRAS') {
    push('Restaurante', extra.restaurantName);
    push('Turno', extra.sampleShift);
    push('Coleta', dateAndTime(extra.collectionDate, extra.collectionTime) || brDateTime(label.openedAt));
    push('Descarte', asText(extra.discardAt) ? brDateTime(asText(extra.discardAt)) : brDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Quantidade', label.quantity);
    push('Observações', label.observations);
    return rows;
  }

  if (label.type === 'PRODUTO_QUIMICO') {
    const dilution = [
      asText(extra.dilutionMl) ? `${asText(extra.dilutionMl)} ml` : '',
      asText(extra.dilutionLiters) ? `${asText(extra.dilutionLiters)} L água` : '',
    ].filter(Boolean).join(' / ');
    push('Finalidade', extra.chemicalPurpose);
    push('Diluição', dilution);
    push('Preparo', dateAndTime(extra.preparationDate, extra.preparationTime) || brDateTime(label.openedAt));
    push('Validade', asText(extra.chemicalValidity) ? brDate(asText(extra.chemicalValidity)) : brDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Lote', label.batch);
    push('Observações', label.observations);
    return rows;
  }

  if (label.type === 'ARMAZENAMENTO_CARNES') {
    push('Tipo de alimento', extra.meatType);
    push('MAPA / SIF', extra.mapaSif);
    push('Recebimento', asText(extra.receiptDate) ? brDate(asText(extra.receiptDate)) : brDateTime(label.openedAt));
    push('Temperatura', temperature(extra.receivingTemperatureC));
    push('Armazenamento', extra.storageType || conservationName(label.conservationMode));
    push('Validade', brDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Lote', label.batch);
    push('Observações', label.observations);
    return rows;
  }

  if (label.type === 'DESCONGELAMENTO_DESSALGUE') {
    push('Método', extra.thawingMethod);
    push('Início', dateAndTime(extra.startDate, extra.startTime) || brDateTime(label.openedAt));
    push('Validade', brDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Conservação', conservationName(label.conservationMode));
    push('Lote', label.batch);
    push('Quantidade', label.quantity);
    push('Observações', label.observations);
    return rows;
  }

  if (label.type === 'REEMBALAGEM') {
    push('Reembalagem', asText(extra.repackagingDate) ? brDate(asText(extra.repackagingDate)) : brDateTime(label.openedAt));
    push('Validade original', asText(extra.originalValidity) ? brDate(asText(extra.originalValidity)) : '');
    push('Nova validade', asText(extra.newValidity) ? brDate(asText(extra.newValidity)) : brDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Conservação', conservationName(label.conservationMode));
    push('Lote', label.batch);
    push('Quantidade', label.quantity);
    push('Observações', label.observations);
    return rows;
  }

  push(labelDateTitle(label.type), brDateTime(label.openedAt));
  push('Validade', brDateTime(label.expiresAt));
  push('Responsável', label.responsibleName);
  push('Conservação', conservationName(label.conservationMode));
  push('Lote', label.batch);
  push('Quantidade', label.quantity);
  push('Marca', label.brand);
  push('Fornecedor', label.supplier);
  push('Observações', label.observations);
  return rows;
}

function trackingUrl(labelId: string) {
  return `${env.frontendUrl.replace(/\/$/, '')}/rastreio/${encodeURIComponent(labelId)}`;
}

function drawQrCode(doc: PDFKit.PDFDocument, value: string, x: number, y: number, size: number) {
  const matrix = encodeQrMatrix(value);
  const quiet = QR_QUIET_ZONE_MODULES;
  const moduleSize = size / (matrix.length + quiet * 2);
  doc.save().rect(x, y, size, size).fillColor('#ffffff').fill();
  matrix.forEach((row, rowIndex) => {
    row.forEach((dark, columnIndex) => {
      if (!dark) return;
      doc.rect(
        x + (columnIndex + quiet) * moduleSize,
        y + (rowIndex + quiet) * moduleSize,
        moduleSize + 0.08,
        moduleSize + 0.08
      );
    });
  });
  doc.fillColor('#000000').fill().restore();
}

function drawThermalLabel(doc: PDFKit.PDFDocument, label: LabelLike) {
  const margin = 4;
  const qrSize = 48;
  const qrX = TOMATE_LABEL_WIDTH - margin - qrSize;
  const qrY = margin;
  const leftRight = qrX - 3;
  const leftWidth = leftRight - margin;
  const footerY = TOMATE_LABEL_HEIGHT - 10;
  const canceled = label.status === 'CANCELADA';

  doc.rect(0, 0, TOMATE_LABEL_WIDTH, TOMATE_LABEL_HEIGHT).fillColor('#ffffff').fill();
  doc.rect(margin, margin, TOMATE_LABEL_WIDTH - margin * 2, TOMATE_LABEL_HEIGHT - margin * 2)
    .lineWidth(0.7).strokeColor('#000000').stroke();

  const nonConforming = label.type === 'NAO_CONFORME';
  doc.font('Helvetica-Bold').fontSize(nonConforming ? 13.5 : 6.5).fillColor('#000000')
    .text(labelTypeName(label.type).toUpperCase(), margin + 4, margin + (nonConforming ? 1 : 2), {
      width: leftWidth - 8, align: 'left', lineBreak: false, ellipsis: true,
    });
  doc.font('Helvetica-Bold').fontSize(nonConforming ? 9 : 11.5)
    .text(label.productName || 'PRODUTO', margin + 4, margin + (nonConforming ? 17 : 12), {
      width: leftWidth - 8, align: 'left', lineBreak: false, ellipsis: true,
    });

  const dividerY = margin + 29;
  doc.moveTo(margin + 3, dividerY).lineTo(leftRight, dividerY)
    .lineWidth(0.7).strokeColor('#000000').stroke();

  const rows = collectRows(label).slice(0, 8);
  const rowsTop = dividerY + 2;
  const rowHeight = (footerY - rowsTop - 1) / Math.max(rows.length, 1);
  const titleWidth = 68;
  rows.forEach((row, index) => {
    const rowY = rowsTop + index * rowHeight;
    if (index > 0) {
      doc.moveTo(margin + 3, rowY).lineTo(leftRight, rowY)
        .lineWidth(0.25).strokeColor('#999999').stroke();
    }
    doc.font('Helvetica-Bold').fontSize(6.1).fillColor('#000000')
      .text(row.label, margin + 4, rowY + 2.6, {
        width: titleWidth,
        height: Math.max(rowHeight - 3, 6),
        lineBreak: false,
        ellipsis: true,
      });
    doc.font('Helvetica-Bold').fontSize(6.6)
      .text(row.value, margin + 5 + titleWidth, rowY + 2.2, {
        width: leftWidth - titleWidth - 10,
        height: Math.max(rowHeight - 2.5, 6),
        align: 'right',
        lineBreak: false,
        ellipsis: true,
      });
  });

  drawQrCode(doc, trackingUrl(label.id), qrX, qrY, qrSize);
  doc.font('Helvetica-Bold').fontSize(5.5).fillColor('#000000')
    .text('RASTREAR', qrX, qrY + qrSize + 1, {
      width: qrSize, align: 'center', lineBreak: false,
    });

  doc.moveTo(margin + 3, footerY).lineTo(TOMATE_LABEL_WIDTH - margin - 3, footerY)
    .lineWidth(0.4).dash(1.3, { space: 1.3 }).strokeColor('#333333').stroke().undash();
  doc.font('Helvetica-Bold').fontSize(4.7).fillColor('#222222')
    .text(`SafeKitchen Smart • 80 × 50 mm • ${label.id}`, margin + 4, footerY + 2.5, {
      width: TOMATE_LABEL_WIDTH - margin * 2 - 8, align: 'center', lineBreak: false, ellipsis: true,
    });

  if (canceled) {
    doc.save().rotate(-18, { origin: [TOMATE_LABEL_WIDTH / 2, TOMATE_LABEL_HEIGHT / 2] })
      .font('Helvetica-Bold').fontSize(30).fillColor('#000000').opacity(0.18)
      .text('CANCELADA', 12, TOMATE_LABEL_HEIGHT / 2 - 12, {
        width: TOMATE_LABEL_WIDTH - 24, align: 'center',
      }).opacity(1).restore();
  }
}

function createThermalPdfBuffer(labels: LabelLike[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [TOMATE_LABEL_WIDTH, TOMATE_LABEL_HEIGHT],
      margin: 0,
      bufferPages: true,
      autoFirstPage: false,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    labels.forEach((label) => {
      doc.addPage({ size: [TOMATE_LABEL_WIDTH, TOMATE_LABEL_HEIGHT], margin: 0 });
      drawThermalLabel(doc, label);
    });
    doc.end();
  });
}

export async function generateLabelPdf(label: LabelLike): Promise<Buffer> {
  return createThermalPdfBuffer([label]);
}

export async function generateBatchLabelsPdf(labels: LabelLike[]): Promise<Buffer> {
  return createThermalPdfBuffer(labels);
}
