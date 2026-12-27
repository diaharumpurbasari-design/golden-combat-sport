import { useEffect, useRef, useState } from 'react';
import type { ProofLogEntry } from '../context/DataContext';
import { fetchPaymentProof } from '../utils/apiClient';
import { formatDateTime } from '../utils/formatters';

type Preview = { url: string; pdf: boolean };

export default function PaymentProofItem({ log }: { log: ProofLogEntry }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = log.previewUrl;
  const local = /^(blob:|data:image\/(png|jpeg|webp|gif);base64,)/i.test(path);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (local) return;
    const abort = new AbortController();
    let url: string | undefined;
    fetchPaymentProof(path, abort.signal).then((file) => {
      if (abort.signal.aborted) return;
      url = URL.createObjectURL(file);
      setPreview({ url, pdf: file.type === 'application/pdf' });
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, local, attempt]);

  const file = local ? { url: path, pdf: false } : preview;
  const open = () => {
    if (failed) {
      setFailed(false);
      setAttempt((n) => n + 1);
    } else {
      dialog.current?.showModal();
    }
  };

  return (
    <>
      <button type="button" onClick={open} disabled={!file && !failed}
        className="w-full p-3 rounded-lg border border-zinc-200 bg-zinc-50/70 hover:border-zinc-950 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer disabled:cursor-wait">
        <span className="flex items-center gap-3 min-w-0">
          {file && !file.pdf ? (
            <img src={file.url} alt={log.fileName} className="w-12 h-12 rounded object-cover border border-zinc-200 bg-white flex-shrink-0" />
          ) : (
            <span className="w-12 shrink-0 text-center text-xs font-semibold">{file ? 'PDF' : failed ? 'Ulangi' : '…'}</span>
          )}
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-zinc-950 break-words">{log.version} — {log.fileName}</span>
            <span className="block text-xs text-zinc-600 mt-0.5 break-words" role="status">
              {failed ? 'Bukti gagal dimuat. Klik untuk mencoba lagi.' : file ? log.note : 'Memuat bukti…'}
            </span>
          </span>
        </span>
        <span className="text-right flex-shrink-0 text-[11px] text-zinc-500 tabular-nums">
          <span className="block font-medium text-zinc-800">{log.uploadedBy}</span>
          {formatDateTime(log.uploadedAt)}
        </span>
      </button>
      {file && (
        <dialog ref={dialog} aria-label="Pratinjau bukti pembayaran" onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }} className="m-auto max-w-lg w-[calc(100%-2rem)] rounded-2xl backdrop:bg-zinc-950/60">
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-zinc-950 break-all">{log.version} — {log.fileName}</p>
              <button type="button" onClick={() => dialog.current?.close()} className="text-xs text-zinc-600 cursor-pointer">Tutup</button>
            </div>
            {file.pdf ? (
              <a href={file.url} target="_blank" rel="noopener noreferrer" className="text-sm underline">Buka bukti PDF di tab baru</a>
            ) : (
              <img src={file.url} alt={log.fileName} className="w-full max-h-[65vh] object-contain rounded-lg border border-zinc-200 bg-zinc-50" />
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
