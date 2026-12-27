@extends('layouts.app')

@section('title', 'Invoice ' . $invoice->no_invoice)
@section('cta_mode', 'none')

@section('content')
@php
    $latestPay = $pendaftar->pembayaran->sortByDesc('id')->first();
    $isLunas = $invoice->status === 'Lunas';
    $metodeText = $latestPay ? ($latestPay->metode === 'tunai' ? 'Tunai' : 'Transfer Bank') : 'Menunggu Pembayaran';
@endphp
<section class="section" style="background:#f3f4f6;min-height:80vh">
    <div class="gcs-container">
        <div class="no-print d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4" style="max-width:440px;margin:0 auto">
            <a href="{{ route('pembayaran.show', $pendaftar->token) }}" class="btn-gcs-light sm">&larr; Kembali</a>
            <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn-gcs-light sm" id="btnDownloadStrukImg"><i class="bi bi-download"></i> Download Struk</button>
                <button type="button" class="btn-gcs sm" onclick="window.print()"><i class="bi bi-printer"></i> Cetak / Simpan PDF</button>
            </div>
        </div>

        <div class="invoice-paper" style="max-width:400px;padding:1.75rem 1.5rem;border-radius:8px;font-family:'Courier New',monospace;font-size:.8rem;line-height:1.55;color:#111">
            <div class="text-center pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                <div style="font-size:1.05rem;font-weight:800;color:#000">Golden Combat Sport</div>
                <div style="font-size:.74rem;color:#52525b">{{ $kontak->alamat }}</div>
                <div style="font-size:.74rem;font-weight:700;color:#18181b;margin-top:2px">{{ $kontak->whatsapp_display }}</div>
            </div>

            <div class="pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                <div class="d-flex justify-content-between gap-2"><span class="muted">No. Invoice</span><strong class="text-end">{{ $invoice->no_invoice }}</strong></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">No. Daftar</span><span class="text-end">{{ $pendaftar->no_registrasi }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Siswa</span><strong class="text-end">{{ $pendaftar->nama_lengkap }}</strong></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Orang Tua</span><span class="text-end">{{ $pendaftar->nama_ortu }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Program</span><span class="text-end">{{ $pendaftar->program->nama ?? 'Pencak Silat' }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Tanggal</span><span class="text-end">{{ \App\Helpers\Gcs::tanggal($invoice->diterbitkan_at) }}</span></div>
            </div>

            <div class="pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                @foreach ($invoice->items as $item)
                    <div class="d-flex justify-content-between gap-2 mb-1">
                        <span>{{ $item['nama'] }}</span>
                        <span class="text-end">{{ \App\Helpers\Gcs::rupiah($item['jumlah']) }}</span>
                    </div>
                @endforeach
            </div>

            <div class="pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                <div class="d-flex justify-content-between"><span class="muted">Subtotal</span><span>{{ \App\Helpers\Gcs::rupiah($invoice->subtotal) }}</span></div>
                <div class="d-flex justify-content-between"><span class="muted">Diskon</span><span>{{ $invoice->diskon > 0 ? '- ' . \App\Helpers\Gcs::rupiah($invoice->diskon) : '0' }}</span></div>
            </div>

            <div class="pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                <div class="d-flex justify-content-between" style="font-size:.92rem"><strong>Total Tagihan</strong><strong>{{ \App\Helpers\Gcs::rupiah($invoice->total) }}</strong></div>
                <div class="d-flex justify-content-between"><span class="muted">Metode</span><span>{{ $metodeText }}</span></div>
                <div class="d-flex justify-content-between"><span class="muted">Status</span><strong style="color:{{ $isLunas ? '#047857' : '#b45309' }}">{{ strtoupper($invoice->status) }}</strong></div>
            </div>

            <div style="font-size:.72rem;color:#52525b">
                <div class="text-center mb-2" style="font-weight:700;color:#18181b">Ketentuan Golden Combat Sport</div>
                <ol class="ps-3 mb-0" style="display:grid;gap:.3rem">
                    <li>Simpan nomor pendaftaran (<strong>{{ $pendaftar->no_registrasi }}</strong>) untuk Cek Status &amp; perpanjangan paket tanpa daftar ulang.</li>
                    <li>Siswa yang melewati jatuh tempo iuran tetap diperbolehkan ikut latihan selama masa tenggang sambil menyelesaikan pembayaran.</li>
                    <li>Bukti pembayaran &amp; nominal yang sudah disetujui admin bersifat permanen.</li>
                    <li>Jadwal rutin mengikuti paket aktif (Kamis 16.30–18.00 / Sabtu 07.30–09.30 WIB).</li>
                </ol>
            </div>

            <div class="text-center mt-4" style="font-size:.74rem;color:#52525b">
                <strong style="color:#111;display:block">Terima Kasih</strong>
                {{ \Carbon\Carbon::parse($invoice->diterbitkan_at)->format('Y-m-d H:i:s') }}
            </div>
        </div>
    </div>
</section>
<script>
document.getElementById('btnDownloadStrukImg')?.addEventListener('click', function () {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 760;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('Golden Combat Sport', 240, 44);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#52525b';
    ctx.fillText(@json($kontak->alamat), 240, 66);
    ctx.fillText(@json($kontak->whatsapp_display), 240, 84);

    const drawDash = (yPos) => {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(28, yPos);
        ctx.lineTo(452, yPos);
        ctx.stroke();
        ctx.restore();
    };
    const drawRow = (label, val, yPos, bold = false) => {
        ctx.fillStyle = bold ? '#09090b' : '#3f3f46';
        ctx.font = bold ? 'bold 14px monospace' : '13px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(label, 28, yPos);
        ctx.textAlign = 'right';
        ctx.fillText(val, 452, yPos);
    };

    drawDash(104);
    drawRow('No. Invoice', @json($invoice->no_invoice), 130);
    drawRow('No. Daftar', @json($pendaftar->no_registrasi), 152);
    drawRow('Siswa', @json($pendaftar->nama_lengkap), 174);
    drawRow('Orang Tua', @json($pendaftar->nama_ortu), 196);
    drawRow('Program', @json($pendaftar->program->nama ?? 'Pencak Silat'), 218);
    drawRow('Tanggal', @json(\App\Helpers\Gcs::tanggal($invoice->diterbitkan_at)), 240);

    drawDash(260);
    let y = 286;
    const items = @json($invoice->items);
    items.forEach(it => {
        drawRow(it.nama, 'Rp' + Number(it.jumlah).toLocaleString('id-ID'), y, true);
        y += 22;
    });

    drawDash(y + 4);
    y += 28;
    drawRow('Subtotal', @json(\App\Helpers\Gcs::rupiah($invoice->subtotal)), y);
    y += 22;
    drawRow('Diskon', @json($invoice->diskon > 0 ? '- ' . \App\Helpers\Gcs::rupiah($invoice->diskon) : '0'), y);
    y += 14;

    drawDash(y + 6);
    y += 32;
    drawRow('Total Tagihan', @json(\App\Helpers\Gcs::rupiah($invoice->total)), y, true);
    y += 22;
    drawRow('Metode', @json($metodeText), y);
    y += 22;
    drawRow('Status', @json(strtoupper($invoice->status)), y, true);
    y += 20;

    drawDash(y + 6);
    y += 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525b';
    ctx.font = '11px monospace';
    [
        'Ketentuan Golden Combat Sport:',
        '1. Simpan nomor pendaftaran untuk Cek Status & perpanjangan.',
        '2. Terlambat iuran tetap boleh latihan selama masa tenggang.',
        '3. Bukti & nominal terkonfirmasi bersifat permanen.',
        '4. Jadwal rutin: Kamis 16.30-18.00 / Sabtu 07.30-09.30 WIB.',
    ].forEach((line) => {
        ctx.fillText(line, 28, y);
        y += 18;
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('Terima Kasih', 240, y + 26);
    ctx.font = '11px monospace';
    ctx.fillStyle = '#71717a';
    ctx.fillText(@json(\Carbon\Carbon::parse($invoice->diterbitkan_at)->format('Y-m-d H:i:s')), 240, y + 46);

    const a = document.createElement('a');
    a.download = 'Struk-' + @json($invoice->no_invoice) + '.png';
    a.href = c.toDataURL('image/png');
    a.click();
});
</script>
@endsection
