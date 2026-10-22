import type { Label, LabelExtraData, LabelType } from '../types';
import { formatPtDate, formatPtDateTime } from './date';
import { labelBaseDateName } from './labels';

export type LabelPrintRow = {
  label: string;
  value: string;
  multiline?: boolean;
};

const typeNames: Record<LabelType, string> = {
  PRODUTO_ABERTO: 'Produto aberto',
  PRODUCAO: 'Produção',
  DESCONGELAMENTO_DESSALGUE: 'Descongelamento / dessalgue',
  ARMAZENAMENTO_CARNES: 'Armazenamento de perecíveis',
  REEMBALAGEM: 'Reembalagem',
  AMOSTRAS: 'Amostra',
  NAO_CONFORME: 'Não conforme',
  PRODUTO_QUIMICO: 'Produto químico',
};

export function labelTypeName(type?: LabelType | string | null) {
  return typeNames[type as LabelType] || type || 'Etiqueta';
}

export function parseLabelExtraData(label: Label): LabelExtraData {
  if (!label.extraData) return {};
  if (typeof label.extraData === 'object') return label.extraData;

  try {
    const parsed = JSON.parse(label.extraData);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function textValue(value: unknown) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.filter(Boolean).join(', ');
  return String(value).trim();
}

export function conservationName(mode?: string | null) {
  const names: Record<string, string> = {
    AMBIENTE: 'Ambiente',
    REFRIGERADO: 'Refrigerado',
    CONGELADO: 'Congelado',
  };

  return names[mode || ''] || mode || '';
}

function dateAndTime(date: unknown, time: unknown) {
  const dateText = textValue(date);
  const timeText = textValue(time);
  return [dateText ? formatPtDate(dateText) : '', timeText].filter(Boolean).join(' ');
}

function temperature(value: unknown) {
  const raw = textValue(value);
  if (!raw) return '';
  return `${raw.replace(/\s*°?C$/i, '')} °C`;
}

export function getLabelPrintRows(label: Label) {
  const extra = parseLabelExtraData(label);
  const rows: LabelPrintRow[] = [];
  const seen = new Set<string>();

  const push = (rowLabel: string, value: unknown, multiline = false) => {
    const normalized = textValue(value);
    if (!normalized || normalized === '—') return;

    const key = `${rowLabel.toLowerCase()}|${normalized.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ label: rowLabel, value: normalized, multiline });
  };

  if (label.type === 'NAO_CONFORME') {
    const reasons = [
      textValue(extra.nonConformityReasons),
      textValue(extra.otherNonConformity),
    ]
      .filter(Boolean)
      .join(', ');

    push('Motivo', reasons, true);
    push('Ação', extra.actionTaken, true);
    push(
      'Identificação',
      textValue(extra.identificationDate)
        ? formatPtDate(textValue(extra.identificationDate))
        : formatPtDateTime(label.openedAt)
    );
    push('Responsável', label.responsibleName);
    push('Observações', label.observations, true);
    push('Lote', label.batch);
    push('Quantidade', label.quantity);
    return rows;
  }

  if (label.type === 'AMOSTRAS') {
    push('Restaurante', extra.restaurantName);
    push('Turno', extra.sampleShift);
    push('Coleta', dateAndTime(extra.collectionDate, extra.collectionTime) || formatPtDateTime(label.openedAt));
    push('Descarte', textValue(extra.discardAt) ? formatPtDateTime(textValue(extra.discardAt)) : formatPtDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Quantidade', label.quantity);
    push('Observações', label.observations, true);
    return rows;
  }

  if (label.type === 'PRODUTO_QUIMICO') {
    const dilution = [
      textValue(extra.dilutionMl) ? `${textValue(extra.dilutionMl)} ml` : '',
      textValue(extra.dilutionLiters) ? `${textValue(extra.dilutionLiters)} L água` : '',
    ]
      .filter(Boolean)
      .join(' / ');

    push('Finalidade', extra.chemicalPurpose, true);
    push('Diluição', dilution);
    push('Preparo', dateAndTime(extra.preparationDate, extra.preparationTime) || formatPtDateTime(label.openedAt));
    push('Validade', textValue(extra.chemicalValidity) ? formatPtDate(textValue(extra.chemicalValidity)) : formatPtDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Lote', label.batch);
    push('Observações', label.observations, true);
    return rows;
  }

  if (label.type === 'ARMAZENAMENTO_CARNES') {
    push('Tipo de alimento', extra.meatType);
    push('MAPA / SIF', extra.mapaSif);
    push('Recebimento', textValue(extra.receiptDate) ? formatPtDate(textValue(extra.receiptDate)) : formatPtDateTime(label.openedAt));
    push('Temperatura', temperature(extra.receivingTemperatureC));
    push('Armazenamento', extra.storageType || conservationName(label.conservationMode));
    push('Validade', formatPtDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Lote', label.batch);
    push('Observações', label.observations, true);
    return rows;
  }

  if (label.type === 'DESCONGELAMENTO_DESSALGUE') {
    push('Método', extra.thawingMethod, true);
    push('Início', dateAndTime(extra.startDate, extra.startTime) || formatPtDateTime(label.openedAt));
    push('Validade', formatPtDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Conservação', conservationName(label.conservationMode));
    push('Lote', label.batch);
    push('Quantidade', label.quantity);
    push('Observações', label.observations, true);
    return rows;
  }

  if (label.type === 'REEMBALAGEM') {
    push('Reembalagem', textValue(extra.repackagingDate) ? formatPtDate(textValue(extra.repackagingDate)) : formatPtDateTime(label.openedAt));
    push('Validade original', textValue(extra.originalValidity) ? formatPtDate(textValue(extra.originalValidity)) : '');
    push('Nova validade', textValue(extra.newValidity) ? formatPtDate(textValue(extra.newValidity)) : formatPtDateTime(label.expiresAt));
    push('Responsável', label.responsibleName);
    push('Conservação', conservationName(label.conservationMode));
    push('Lote', label.batch);
    push('Quantidade', label.quantity);
    push('Observações', label.observations, true);
    return rows;
  }

  push(labelBaseDateName(label.type), formatPtDateTime(label.openedAt));
  push('Validade', formatPtDateTime(label.expiresAt));
  push('Responsável', label.responsibleName);
  push('Conservação', conservationName(label.conservationMode));
  push('Lote', label.batch);
  push('Quantidade', label.quantity);
  push('Marca', label.brand);
  push('Fornecedor', label.supplier);
  push('Observações', label.observations, true);
  return rows;
}

export function labelTrackingUrl(labelId: string, origin?: string) {
  const base = String(
    origin || (typeof window !== 'undefined' ? window.location.origin : '')
  ).replace(/\/$/, '');

  return `${base}/rastreio/${encodeURIComponent(labelId)}`;
}
