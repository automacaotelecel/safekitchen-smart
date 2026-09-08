import { ArrowLeft, QrCode, RefreshCcw, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { api } from '../api/client';
import { LabelQrCode } from '../components/LabelQrCode';
import type { Label } from '../types';
import {
  getLabelPrintRows,
  labelTrackingUrl,
  labelTypeName,
} from '../utils/labelPrintData';

type TraceableLabel = Label & {
  restaurant?: { name?: string | null } | null;
};

function statusName(status?: string | null) {
  const names: Record<string, string> = {
    ATIVA: 'Ativa',
    VALIDA: 'Válida',
    VENCIDA: 'Vencida',
    PROXIMA: 'Vence em breve',
    CANCELADA: 'Cancelada',
  };

  return names[status || ''] || status || 'Não informado';
}

export function LabelTrace() {
  const { id = '' } = useParams();
  const [label, setLabel] = useState<TraceableLabel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    if (!id) {
      setError('Código de rastreio inválido.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await api<TraceableLabel>(`/api/labels/${encodeURIComponent(id)}`);
      setLabel(data);
    } catch (reason) {
      setLabel(null);
      setError(
        reason instanceof Error
          ? reason.message
          : 'Não foi possível rastrear esta etiqueta.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  const rows = label ? getLabelPrintRows(label) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/historico"
            className="inline-flex items-center gap-2 text-sm font-black text-safe-green"
          >
            <ArrowLeft size={17} /> Voltar ao histórico
          </Link>
          <p className="mt-5 text-xs font-black uppercase tracking-[0.25em] text-safe-green">
            Rastreabilidade
          </p>
          <h1 className="mt-2 text-3xl font-black text-safe-dark dark:text-white">
            Dados da etiqueta
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-safe-dark shadow-sm disabled:opacity-50 dark:border-white/10 dark:bg-[#202020] dark:text-white"
        >
          <RefreshCcw size={16} /> Atualizar
        </button>
      </div>

      {loading && (
        <div className="rounded-[28px] border border-slate-200 bg-white p-8 text-center font-bold text-slate-500 dark:border-white/10 dark:bg-[#202020]">
          Consultando a etiqueta…
        </div>
      )}

      {error && (
        <div className="rounded-[28px] border border-red-200 bg-red-50 p-6 font-bold text-red-700">
          {error}
        </div>
      )}

      {label && !loading && (
        <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
          <article className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#202020]">
            <header
              className={`p-6 text-white ${
                label.type === 'NAO_CONFORME' ? 'bg-red-700' : 'bg-safe-dark'
              }`}
            >
              <p
                className={`font-black uppercase tracking-wider ${
                  label.type === 'NAO_CONFORME' ? 'text-3xl' : 'text-sm'
                }`}
              >
                {labelTypeName(label.type)}
              </p>
              <h2 className="mt-2 text-2xl font-black uppercase">
                {label.productName || 'Produto'}
              </h2>
              <div className="mt-4 flex flex-wrap gap-2 text-xs font-black">
                <span className="rounded-full bg-white/15 px-3 py-1.5">
                  Status: {statusName(label.status)}
                </span>
                {label.restaurant?.name && (
                  <span className="rounded-full bg-white/15 px-3 py-1.5">
                    {label.restaurant.name}
                  </span>
                )}
              </div>
            </header>

            <div className="grid gap-x-8 p-6 md:grid-cols-2">
              {rows.map((row) => (
                <div
                  key={`${row.label}-${row.value}`}
                  className="border-b border-slate-100 py-3 dark:border-white/10"
                >
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {row.label}
                  </p>
                  <p className="mt-1 break-words text-sm font-black text-safe-dark dark:text-white">
                    {row.value}
                  </p>
                </div>
              ))}
            </div>

            <footer className="flex items-center gap-2 border-t border-slate-100 px-6 py-4 text-xs font-bold text-slate-500 dark:border-white/10 dark:text-slate-300">
              <ShieldCheck size={17} className="text-safe-green" />
              Registro protegido da empresa • ID {label.id}
            </footer>
          </article>

          <aside className="h-fit rounded-[28px] border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-[#202020]">
            <div className="mx-auto w-full max-w-[210px] rounded-2xl border border-slate-200 bg-white p-2">
              <LabelQrCode value={labelTrackingUrl(label.id)} />
            </div>
            <p className="mt-4 flex items-center justify-center gap-2 text-sm font-black text-safe-dark dark:text-white">
              <QrCode size={18} className="text-safe-green" /> QR de rastreio
            </p>
            <p className="mt-2 text-xs font-semibold leading-5 text-slate-500 dark:text-slate-300">
              O acesso exige login e só exibe etiquetas vinculadas à mesma empresa.
            </p>
          </aside>
        </section>
      )}
    </div>
  );
}

export default LabelTrace;
