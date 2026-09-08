const QR_VERSION = 6;
const QR_SIZE = QR_VERSION * 4 + 17;
const DATA_CODEWORDS = 108;
const BLOCK_COUNT = 4;
const DATA_CODEWORDS_PER_BLOCK = 27;
const TOTAL_CODEWORDS_PER_BLOCK = 43;
const EC_CODEWORDS_PER_BLOCK =
  TOTAL_CODEWORDS_PER_BLOCK - DATA_CODEWORDS_PER_BLOCK;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

let fieldValue = 1;
for (let index = 0; index < 255; index += 1) {
  GF_EXP[index] = fieldValue;
  GF_LOG[fieldValue] = index;
  fieldValue <<= 1;
  if (fieldValue & 0x100) fieldValue ^= 0x11d;
}
for (let index = 255; index < GF_EXP.length; index += 1) {
  GF_EXP[index] = GF_EXP[index - 255];
}

function gfMultiply(left: number, right: number) {
  if (left === 0 || right === 0) return 0;
  return GF_EXP[GF_LOG[left] + GF_LOG[right]];
}

function generatorPolynomial(degree: number) {
  let polynomial = [1];

  for (let exponent = 0; exponent < degree; exponent += 1) {
    const next = new Array<number>(polynomial.length + 1).fill(0);
    const alpha = GF_EXP[exponent];

    polynomial.forEach((coefficient, index) => {
      next[index] ^= coefficient;
      next[index + 1] ^= gfMultiply(coefficient, alpha);
    });

    polynomial = next;
  }

  return polynomial;
}

const ERROR_GENERATOR = generatorPolynomial(EC_CODEWORDS_PER_BLOCK);

function errorCorrectionCodewords(data: number[]) {
  const message = [...data, ...new Array<number>(EC_CODEWORDS_PER_BLOCK).fill(0)];

  for (let offset = 0; offset < data.length; offset += 1) {
    const factor = message[offset];
    if (!factor) continue;

    ERROR_GENERATOR.forEach((coefficient, index) => {
      message[offset + index] ^= gfMultiply(coefficient, factor);
    });
  }

  return message.slice(data.length);
}

function createCodewords(value: string) {
  const bytes = Array.from(new TextEncoder().encode(value));
  const bits: number[] = [];
  const maxBits = DATA_CODEWORDS * 8;

  const appendBits = (number: number, length: number) => {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
      bits.push((number >>> bit) & 1);
    }
  };

  // Versão 6, modo byte, correção M: até 106 bytes úteis.
  if (bytes.length > 106) {
    throw new Error('O endereço de rastreio ficou longo demais para o QR Code.');
  }

  appendBits(0b0100, 4);
  appendBits(bytes.length, 8);
  bytes.forEach((byte) => appendBits(byte, 8));

  const terminatorLength = Math.min(4, maxBits - bits.length);
  for (let index = 0; index < terminatorLength; index += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data: number[] = [];
  for (let offset = 0; offset < bits.length; offset += 8) {
    let byte = 0;
    for (let bit = 0; bit < 8; bit += 1) byte = (byte << 1) | bits[offset + bit];
    data.push(byte);
  }

  let padIndex = 0;
  while (data.length < DATA_CODEWORDS) {
    data.push(padIndex % 2 === 0 ? 0xec : 0x11);
    padIndex += 1;
  }

  const blocks = Array.from({ length: BLOCK_COUNT }, (_, blockIndex) =>
    data.slice(
      blockIndex * DATA_CODEWORDS_PER_BLOCK,
      (blockIndex + 1) * DATA_CODEWORDS_PER_BLOCK
    )
  );
  const errorBlocks = blocks.map(errorCorrectionCodewords);
  const result: number[] = [];

  for (let index = 0; index < DATA_CODEWORDS_PER_BLOCK; index += 1) {
    blocks.forEach((block) => result.push(block[index]));
  }
  for (let index = 0; index < EC_CODEWORDS_PER_BLOCK; index += 1) {
    errorBlocks.forEach((block) => result.push(block[index]));
  }

  return result;
}

type QrModule = boolean | null;

function blankMatrix(): QrModule[][] {
  return Array.from({ length: QR_SIZE }, () =>
    new Array<QrModule>(QR_SIZE).fill(null)
  );
}

function setupFinder(matrix: QrModule[][], row: number, column: number) {
  for (let rowOffset = -1; rowOffset <= 7; rowOffset += 1) {
    for (let columnOffset = -1; columnOffset <= 7; columnOffset += 1) {
      const currentRow = row + rowOffset;
      const currentColumn = column + columnOffset;
      if (
        currentRow < 0 ||
        currentRow >= QR_SIZE ||
        currentColumn < 0 ||
        currentColumn >= QR_SIZE
      ) {
        continue;
      }

      const inside =
        rowOffset >= 0 &&
        rowOffset <= 6 &&
        columnOffset >= 0 &&
        columnOffset <= 6;
      matrix[currentRow][currentColumn] =
        inside &&
        (rowOffset === 0 ||
          rowOffset === 6 ||
          columnOffset === 0 ||
          columnOffset === 6 ||
          (rowOffset >= 2 &&
            rowOffset <= 4 &&
            columnOffset >= 2 &&
            columnOffset <= 4));
    }
  }
}

function setupAlignment(matrix: QrModule[][]) {
  const positions = [6, 34];

  positions.forEach((row) => {
    positions.forEach((column) => {
      if (matrix[row][column] !== null) return;

      for (let rowOffset = -2; rowOffset <= 2; rowOffset += 1) {
        for (let columnOffset = -2; columnOffset <= 2; columnOffset += 1) {
          matrix[row + rowOffset][column + columnOffset] =
            Math.max(Math.abs(rowOffset), Math.abs(columnOffset)) !== 1;
        }
      }
    });
  });
}

function setupTiming(matrix: QrModule[][]) {
  for (let index = 8; index < QR_SIZE - 8; index += 1) {
    if (matrix[index][6] === null) matrix[index][6] = index % 2 === 0;
    if (matrix[6][index] === null) matrix[6][index] = index % 2 === 0;
  }
}

function bitLength(value: number) {
  let length = 0;
  while (value) {
    length += 1;
    value >>>= 1;
  }
  return length;
}

function formatBits(mask: number) {
  const generator = 0x537;
  const formatMask = 0x5412;
  // Nível M usa o valor 00 nos dois bits de correção.
  const data = mask;
  let remainder = data << 10;

  while (bitLength(remainder) >= bitLength(generator)) {
    remainder ^= generator << (bitLength(remainder) - bitLength(generator));
  }

  return ((data << 10) | remainder) ^ formatMask;
}

function setupFormat(matrix: QrModule[][], mask: number) {
  const bits = formatBits(mask);

  for (let index = 0; index < 15; index += 1) {
    const dark = ((bits >>> index) & 1) === 1;

    if (index < 6) matrix[index][8] = dark;
    else if (index < 8) matrix[index + 1][8] = dark;
    else matrix[QR_SIZE - 15 + index][8] = dark;

    if (index < 8) matrix[8][QR_SIZE - index - 1] = dark;
    else if (index === 8) matrix[8][7] = dark;
    else matrix[8][15 - index - 1] = dark;
  }

  matrix[QR_SIZE - 8][8] = true;
}

function masked(mask: number, row: number, column: number) {
  switch (mask) {
    case 0:
      return (row + column) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return column % 3 === 0;
    case 3:
      return (row + column) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(column / 3)) % 2 === 0;
    case 5:
      return ((row * column) % 2) + ((row * column) % 3) === 0;
    case 6:
      return (((row * column) % 2) + ((row * column) % 3)) % 2 === 0;
    default:
      return (((row * column) % 3) + ((row + column) % 2)) % 2 === 0;
  }
}

function mapData(matrix: QrModule[][], codewords: number[], mask: number) {
  let row = QR_SIZE - 1;
  let direction = -1;
  let byteIndex = 0;
  let bitIndex = 7;

  for (let column = QR_SIZE - 1; column > 0; column -= 2) {
    if (column === 6) column -= 1;

    while (true) {
      for (let offset = 0; offset < 2; offset += 1) {
        const currentColumn = column - offset;
        if (matrix[row][currentColumn] !== null) continue;

        let dark =
          byteIndex < codewords.length &&
          ((codewords[byteIndex] >>> bitIndex) & 1) === 1;
        if (masked(mask, row, currentColumn)) dark = !dark;
        matrix[row][currentColumn] = dark;

        bitIndex -= 1;
        if (bitIndex < 0) {
          byteIndex += 1;
          bitIndex = 7;
        }
      }

      row += direction;
      if (row < 0 || row >= QR_SIZE) {
        row -= direction;
        direction = -direction;
        break;
      }
    }
  }
}

function buildMatrix(codewords: number[], mask: number) {
  const matrix = blankMatrix();
  setupFinder(matrix, 0, 0);
  setupFinder(matrix, QR_SIZE - 7, 0);
  setupFinder(matrix, 0, QR_SIZE - 7);
  setupAlignment(matrix);
  setupTiming(matrix);
  setupFormat(matrix, mask);
  mapData(matrix, codewords, mask);
  return matrix.map((row) => row.map(Boolean));
}

function penalty(matrix: boolean[][]) {
  let score = 0;
  let darkModules = 0;

  const scoreLine = (line: boolean[]) => {
    let runColor = line[0];
    let runLength = 1;

    for (let index = 1; index <= line.length; index += 1) {
      if (index < line.length && line[index] === runColor) {
        runLength += 1;
      } else {
        if (runLength >= 5) score += 3 + runLength - 5;
        runColor = line[index];
        runLength = 1;
      }
    }

    for (let index = 0; index <= line.length - 7; index += 1) {
      const finderLike =
        line[index] &&
        !line[index + 1] &&
        line[index + 2] &&
        line[index + 3] &&
        line[index + 4] &&
        !line[index + 5] &&
        line[index + 6];
      if (!finderLike) continue;

      const before = index >= 4 && line.slice(index - 4, index).every((item) => !item);
      const after =
        index + 11 <= line.length &&
        line.slice(index + 7, index + 11).every((item) => !item);
      if (before || after) score += 40;
    }
  };

  for (let row = 0; row < QR_SIZE; row += 1) {
    scoreLine(matrix[row]);
    scoreLine(matrix.map((line) => line[row]));

    for (let column = 0; column < QR_SIZE; column += 1) {
      if (matrix[row][column]) darkModules += 1;
      if (
        row < QR_SIZE - 1 &&
        column < QR_SIZE - 1 &&
        matrix[row][column] === matrix[row + 1][column] &&
        matrix[row][column] === matrix[row][column + 1] &&
        matrix[row][column] === matrix[row + 1][column + 1]
      ) {
        score += 3;
      }
    }
  }

  const darkPercentage = (darkModules * 100) / (QR_SIZE * QR_SIZE);
  score += Math.floor(Math.abs(darkPercentage - 50) / 5) * 10;
  return score;
}

const cache = new Map<string, boolean[][]>();

export function encodeQrMatrix(value: string) {
  const normalized = value.trim();
  if (!normalized) throw new Error('Informe o conteúdo do QR Code.');

  const cached = cache.get(normalized);
  if (cached) return cached;

  const codewords = createCodewords(normalized);
  let bestMatrix = buildMatrix(codewords, 0);
  let bestPenalty = penalty(bestMatrix);

  for (let mask = 1; mask < 8; mask += 1) {
    const candidate = buildMatrix(codewords, mask);
    const candidatePenalty = penalty(candidate);
    if (candidatePenalty < bestPenalty) {
      bestMatrix = candidate;
      bestPenalty = candidatePenalty;
    }
  }

  if (cache.size >= 100) cache.clear();
  cache.set(normalized, bestMatrix);
  return bestMatrix;
}

export const QR_QUIET_ZONE_MODULES = 4;

