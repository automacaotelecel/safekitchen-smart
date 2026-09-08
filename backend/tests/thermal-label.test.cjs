const assert = require('node:assert/strict');
const test = require('node:test');

const {
  generateBatchLabelsPdf,
  generateLabelPdf,
} = require('../dist/modules/labels/pdf.service.js');
const { encodeQrMatrix } = require('../dist/modules/labels/qr-code.js');

const sample = {
  id: 'label-test',
  type: 'PRODUTO_ABERTO',
  productName: 'ARROZ COZIDO',
  conservationMode: 'REFRIGERADO',
  openedAt: new Date('2026-07-28T12:00:00.000Z'),
  expiresAt: new Date('2026-07-29T12:00:00.000Z'),
  responsibleName: 'Janaína',
  status: 'ATIVA',
};

test('PDF individual usa página térmica de 80 x 50 mm para Tomate MDK-022', async () => {
  const buffer = await generateLabelPdf(sample);
  const pdf = buffer.toString('latin1');

  assert.equal(buffer.subarray(0, 4).toString(), '%PDF');
  assert.match(pdf, /\/MediaBox \[0 0 226\.771654 141\.732283\]/);
});

test('QR de rastreio gera matriz válida no tamanho previsto', () => {
  const matrix = encodeQrMatrix('https://safekitchen.example/rastreio/label-test');

  assert.equal(matrix.length, 41);
  assert.ok(matrix.every((row) => row.length === 41));
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[1][1], false);
  assert.equal(matrix[3][3], true);
});

test('lote térmico cria uma página por etiqueta', async () => {
  const buffer = await generateBatchLabelsPdf([sample, { ...sample, id: 'label-2' }]);
  const pdf = buffer.toString('latin1');
  const pageMatches = pdf.match(/\/Type \/Page\b/g) || [];

  assert.equal(pageMatches.length, 2);
});
