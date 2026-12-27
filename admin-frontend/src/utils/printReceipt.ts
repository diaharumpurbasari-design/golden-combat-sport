export type ReceiptPrintMode = 'thermal-58' | 'thermal-80' | 'pdf-a4';

export function triggerReceiptPrint(mode: ReceiptPrintMode) {
  const existingStyle = document.getElementById('gcs-dynamic-page-style');
  if (existingStyle) existingStyle.remove();

  const style = document.createElement('style');
  style.id = 'gcs-dynamic-page-style';
  style.media = 'print';

  if (mode === 'thermal-58') {
    style.textContent = '@page { size: 58mm auto; margin: 2mm; }';
  } else if (mode === 'thermal-80') {
    style.textContent = '@page { size: 80mm auto; margin: 3mm; }';
  } else {
    style.textContent = '@page { size: A4 portrait; margin: 12mm; }';
  }

  document.head.appendChild(style);
  document.body.classList.add('printing-receipt', mode);

  const cleanup = () => {
    document.body.classList.remove('printing-receipt', 'thermal-58', 'thermal-80', 'pdf-a4');
    style.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  window.print();
  // Fallback cleanup if browser doesn't fire afterprint promptly
  setTimeout(cleanup, 1500);
}
