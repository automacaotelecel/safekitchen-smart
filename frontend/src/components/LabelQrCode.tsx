import { useMemo } from 'react';

import { encodeQrMatrix, QR_QUIET_ZONE_MODULES } from '../utils/qrCode';

export function LabelQrCode({ value, title = 'Rastrear etiqueta' }: { value: string; title?: string }) {
  const { path, size } = useMemo(() => {
    const matrix = encodeQrMatrix(value);
    const quiet = QR_QUIET_ZONE_MODULES;
    const commands: string[] = [];

    matrix.forEach((row, rowIndex) => {
      row.forEach((dark, columnIndex) => {
        if (dark) commands.push(`M${columnIndex + quiet} ${rowIndex + quiet}h1v1h-1z`);
      });
    });

    return {
      path: commands.join(''),
      size: matrix.length + quiet * 2,
    };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={title}
      shapeRendering="crispEdges"
      className="h-full w-full bg-white"
    >
      <title>{title}</title>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export default LabelQrCode;
