import { useRef, useState } from 'react';

export function useSave() {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  async function save<T>(action: () => Promise<T>): Promise<{ value: T } | undefined> {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setSaveError('');
    try {
      return { value: await action() };
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Data gagal disimpan. Silakan coba lagi.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { save, saving, saveError };
}
