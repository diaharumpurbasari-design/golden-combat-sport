import { OutlinedButton, PrimaryButton } from './Buttons';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Ya, Hapus',
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-xl p-6 space-y-4"
      >
        <div>
          <h3 className="text-base font-bold text-zinc-950">{title}</h3>
          <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">{message}</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <OutlinedButton type="button" onClick={onCancel} className="h-9 px-4 text-xs">
            Batal
          </OutlinedButton>
          {danger ? (
            <button
              type="button"
              onClick={onConfirm}
              className="h-9 px-4 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
            >
              {confirmLabel}
            </button>
          ) : (
            <PrimaryButton type="button" onClick={onConfirm} className="h-9 px-4 text-xs">
              {confirmLabel}
            </PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}
