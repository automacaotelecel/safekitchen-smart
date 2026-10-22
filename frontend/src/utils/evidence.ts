import { api, API_URL, getToken, uploadToSignedUrl } from '../api/client';
import type { StoredDocument } from '../types';

export type StorageInfo = {
  enabled: boolean;
  maxDocumentBytes: number;
};

export function evidenceMimeType(file: File) {
  const mime = file.type.toLowerCase().trim();
  if (['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'].includes(mime)) return mime;
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.txt')) return 'text/plain';
  throw new Error('Formato não permitido. Utilize PDF, JPG, PNG, WebP ou TXT.');
}

export async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const chunkSize = 8192;
  let output = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    output += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(output);
}

export async function openDocumentAttachment(documentId: string) {
  const data = await api<{ url?: string; inline?: boolean; fileName?: string | null }>(`/api/documents/${documentId}/download-url`);
  if (data.url) { window.open(data.url, '_blank', 'noopener,noreferrer'); return; }
  if (!data.inline) throw new Error('O documento não possui arquivo.');
  const response = await fetch(`${API_URL}/api/documents/${documentId}/content`, { headers: { Authorization: `Bearer ${getToken() || ''}` } });
  if (!response.ok) throw new Error('Não foi possível abrir o anexo.');
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = data.fileName || 'evidencia';
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function uploadEvidenceDocument(input: {
  file: File;
  name: string;
  category: string;
  notes?: string | null;
}) {
  const storage = await api<StorageInfo & { mode?: string }>('/api/documents/storage');
  validateEvidenceFile(input.file, storage);
  if (storage.mode === 'DATABASE') {
    return api<StoredDocument>('/api/documents/upload-inline', { method: 'POST', body: JSON.stringify({
      name: input.name, category: input.category,
      fileName: input.file.name, mimeType: evidenceMimeType(input.file),
      contentBase64: await fileToBase64(input.file), notes: input.notes || null,
    }) });
  }
  const signed = await api<{
    uploadUrl: string;
    storageKey: string;
    headers: Record<string, string>;
  }>('/api/documents/upload-url', {
    method: 'POST',
    body: JSON.stringify({
      fileName: input.file.name,
      mimeType: evidenceMimeType(input.file),
      sizeBytes: input.file.size,
    }),
  });

  await uploadToSignedUrl(signed.uploadUrl, input.file, signed.headers);

  return api<StoredDocument>('/api/documents', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      category: input.category,
      fileName: input.file.name,
      mimeType: evidenceMimeType(input.file),
      sizeBytes: input.file.size,
      storageKey: signed.storageKey,
      reminderDays: 30,
      notes: input.notes || null,
    }),
  });
}

export async function openEvidenceDocument(documentId: string) {
  await openDocumentAttachment(documentId);
}

export function validateEvidenceFile(file: File, storage: StorageInfo) {
  evidenceMimeType(file);
  if (!storage.enabled) {
    throw new Error('Configure o armazenamento de arquivos antes de anexar evidências.');
  }

  if (storage.maxDocumentBytes && file.size > storage.maxDocumentBytes) {
    throw new Error(
      `O arquivo excede o limite de ${Math.round(storage.maxDocumentBytes / 1024 / 1024)} MB.`
    );
  }
}

