@extends('layouts.app')

@section('title', 'Invoice ' . $invoice->no_invoice)
@section('cta_mode', 'none')

@push('styles')
<style>
@media print {
    @page {
        size: auto;
        margin: 10mm;
    }
    html, body, .gcs-body {
        background: #fff !important;
        margin: 0 !important;
        padding: 0 !important;
    }
    header, footer, nav, .gcs-nav, .gcs-topbar, .topbar, .wa-float, .scroll-progress, .no-print {
        display: none !important;
    }
    main, .section, .gcs-container {
        background: #fff !important;
        padding: 0 !important;
        margin: 0 auto !important;
        min-height: 0 !important;
        max-width: 100% !important;
    }
    .invoice-paper {
        max-width: 420px !important;
        width: 100% !important;
        margin: 0 auto !important;
        border: 1px solid #d4d4d8 !important;
        box-shadow: none !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        font-size: 0.78rem !important;
        line-height: 1.45 !important;
        padding: 1.25rem 1.15rem !important;
    }
}
</style>
@endpush

@section('content')
@php
    $isLunas = $invoice->status === 'Lunas';
    $metodeText = $latestPay ? ($latestPay->metode === 'tunai' ? 'Tunai' : 'Transfer Bank') : 'Menunggu Pembayaran';
    $showRekening = !$isLunas && isset($pengaturan) && $pengaturan->transfer_aktif && $pengaturan->no_rekening;
    $namaKontak = isset($pengaturan) && $pengaturan->atas_nama ? $pengaturan->atas_nama : 'Admin Golden Combat Sport';
    $jadwalDinamis = $pendaftar->ringkasan_sesi ?: 'Sesuai jadwal latihan aktif';
    $waktuTerbitWib = \Carbon\Carbon::parse($invoice->diterbitkan_at)->timezone('Asia/Jakarta');
    $batasBayar = $waktuTerbitWib->copy()->addHours(24);
    $batasBayarText = \App\Helpers\Gcs::tanggal($batasBayar) . ', ' . $batasBayar->format('H.i') . ' WIB';
    $ketentuanLines = [
        "Simpan nomor pendaftaran ({$pendaftar->no_registrasi}) untuk Cek Status & perpanjangan paket tanpa daftar ulang.",
        "Bukti pembayaran & nominal yang sudah disetujui admin bersifat permanen.",
        "Jadwal rutin: {$jadwalDinamis}.",
    ];
@endphp
<section class="section" style="background:#f3f4f6;min-height:80vh;padding-top:2.5rem;padding-bottom:3rem">
    <div class="gcs-container">
        <div class="invoice-paper mx-auto" style="max-width:420px;background:#fff;border:1px solid #e4e4e7;box-shadow:0 4px 18px rgba(0,0,0,.05);padding:1.75rem 1.5rem;border-radius:12px;font-family:'Courier New',monospace;font-size:.8rem;line-height:1.55;color:#111">
            <div class="text-center pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                <div style="font-size:1.05rem;font-weight:800;color:#000">Golden Combat Sport</div>
                <div style="font-size:.74rem;color:#52525b">{{ $kontak->alamat }}</div>
                <div style="font-size:.74rem;font-weight:700;color:#18181b;margin-top:4px">WA Admin: {{ $kontak->whatsapp_display }}</div>
                <div style="font-size:.72rem;color:#52525b">a.n. {{ $namaKontak }}</div>
            </div>

            <div class="pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1">
                <div class="d-flex justify-content-between gap-2"><span class="muted">No. Invoice</span><strong class="text-end">{{ $invoice->no_invoice }}</strong></div>
                @if ($latestPay)
                    <div class="d-flex justify-content-between gap-2"><span class="muted">No. Transaksi</span><strong class="text-end">{{ $latestPay->no_pembayaran }}</strong></div>
                @endif
                <div class="d-flex justify-content-between gap-2"><span class="muted">No. Daftar</span><span class="text-end">{{ $pendaftar->no_registrasi }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Siswa</span><strong class="text-end">{{ $pendaftar->nama_lengkap }}</strong></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Orang Tua</span><span class="text-end">{{ $pendaftar->nama_ortu }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Program</span><span class="text-end">{{ $pendaftar->program->nama ?? 'Pencak Silat' }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Tanggal</span><span class="text-end">{{ \App\Helpers\Gcs::tanggal($invoice->diterbitkan_at) }}</span></div>
                <div class="d-flex justify-content-between gap-2"><span class="muted">Jam</span><span class="text-end">{{ $waktuTerbitWib->format('H.i') }} WIB</span></div>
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
                @if (!$isLunas)
                    <div class="d-flex justify-content-between gap-2 mt-1"><span class="muted">Batas Bayar</span><strong class="text-end" style="color:#92400e">{{ $batasBayarText }}</strong></div>
                @endif
            </div>

            @if ($showRekening)
                <div class="pb-3 mb-3" style="border-bottom:1px dashed #cbd5e1;font-size:.76rem">
                    <div class="text-center mb-1" style="font-weight:700;color:#18181b">Rekening Tujuan Transfer</div>
                    <div class="d-flex justify-content-between gap-2"><span class="muted">Bank</span><strong>{{ $pengaturan->nama_bank ?: 'Transfer Bank' }}</strong></div>
                    <div class="d-flex justify-content-between gap-2"><span class="muted">No. Rek</span><strong>{{ $pengaturan->no_rekening }}</strong></div>
                    <div class="d-flex justify-content-between gap-2"><span class="muted">A.n.</span><strong class="text-end">{{ $namaKontak }}</strong></div>
                </div>
            @endif

            <div style="font-size:.72rem;color:#52525b">
                <div class="text-center mb-2" style="font-weight:700;color:#18181b">Ketentuan Golden Combat Sport</div>
                <ol class="ps-3 mb-0" style="display:grid;gap:.35rem">
                    @foreach ($ketentuanLines as $line)
                        <li>{{ $line }}</li>
                    @endforeach
                </ol>
            </div>

            <div class="text-center mt-4" style="font-size:.74rem;color:#52525b">
                <strong style="color:#111;display:block">Terima Kasih</strong>
                {{ $waktuTerbitWib->format('Y-m-d H:i:s') }} WIB
            </div>
        </div>

        <div class="no-print mx-auto mt-4 d-flex flex-wrap justify-content-center align-items-center gap-2" style="max-width:460px">
            @unless ($dibagikan)
                <a href="{{ route('pembayaran.show', $pendaftar->token) }}" class="btn-gcs-light sm" style="white-space:nowrap">&larr; Kembali</a>
            @endunless
            <button type="button" class="btn-gcs-light sm" id="btnDownloadStrukImg" style="white-space:nowrap"><i class="bi bi-download"></i> Download Struk</button>
            <button type="button" class="btn-gcs sm" onclick="window.print()" style="white-space:nowrap"><i class="bi bi-printer"></i> Cetak / Simpan PDF</button>
        </div>
    </div>
</section>
<script>
document.getElementById('btnDownloadStrukImg')?.addEventListener('click', function () {
    const showRek = @json($showRekening);
    const transaksi = @json($latestPay?->no_pembayaran);
    const items = @json($invoice->items);
    const ketentuan = @json($ketentuanLines);
    const bankName = @json($pengaturan->nama_bank ?? 'Transfer Bank');
    const bankNo = @json($pengaturan->no_rekening ?? '');
    const namaKontak = @json($namaKontak);
    const alamat = @json($kontak->alamat);
    const waDisplay = @json($kontak->whatsapp_display);

    const wrapText = (ctx, text, maxW) => {
        const words = String(text).split(' ');
        const lines = [];
        let cur = '';
        words.forEach((w) => {
            const test = cur ? cur + ' ' + w : w;
            if (ctx.measureText(test).width > maxW && cur) {
                lines.push(cur);
                cur = w;
            } else {
                cur = test;
            }
        });
        if (cur) lines.push(cur);
        return lines;
    };

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    mctx.font = '11px monospace';
    const alamatLines = wrapText(mctx, alamat, 420);
    const ketentuanWrapped = [];
    ketentuan.forEach((line, idx) => {
        const wrapped = wrapText(mctx, (idx + 1) + '. ' + line, 412);
        wrapped.forEach((wl) => ketentuanWrapped.push(wl));
    });

    const totalHeight =
        130 +
        (alamatLines.length * 16) +
        (transaksi ? 22 : 0) +
        196 +
        (items.length * 22) +
        136 +
        (@json(!$isLunas) ? 22 : 0) +
        (showRek ? 92 : 0) +
        48 +
        (ketentuanWrapped.length * 17) +
        82;

    const c = document.createElement('canvas');
    c.width = 480;
    c.height = Math.max(760, totalHeight);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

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
    const drawRow = (label, val, yPos, bold = false, color = null) => {
        ctx.fillStyle = color || (bold ? '#09090b' : '#3f3f46');
        ctx.font = bold ? 'bold 13px monospace' : '12.5px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(label, 28, yPos);
        ctx.textAlign = 'right';
        ctx.fillText(String(val), 452, yPos, 424 - ctx.measureText(label).width - 10);
    };

    let y = 40;
    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('Golden Combat Sport', 240, y);
    y += 22;

    ctx.font = '11.5px monospace';
    ctx.fillStyle = '#52525b';
    alamatLines.forEach((al) => {
        ctx.fillText(al, 240, y);
        y += 16;
    });
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('WA Admin: ' + waDisplay, 240, y + 4);
    y += 20;
    ctx.fillStyle = '#52525b';
    ctx.font = '11.5px monospace';
    ctx.fillText('a.n. ' + namaKontak, 240, y);
    y += 18;

    drawDash(y);
    y += 24;
    drawRow('No. Invoice', @json($invoice->no_invoice), y, true); y += 22;
    if (transaksi) { drawRow('No. Transaksi', transaksi, y, true); y += 22; }
    drawRow('No. Daftar', @json($pendaftar->no_registrasi), y); y += 22;
    drawRow('Siswa', @json($pendaftar->nama_lengkap), y, true); y += 22;
    drawRow('Orang Tua', @json($pendaftar->nama_ortu), y); y += 22;
    drawRow('Program', @json($pendaftar->program->nama ?? 'Pencak Silat'), y); y += 22;
    drawRow('Tanggal', @json(\App\Helpers\Gcs::tanggal($invoice->diterbitkan_at)), y); y += 22;
    drawRow('Jam', @json($waktuTerbitWib->format('H.i') . ' WIB'), y); y += 16;

    drawDash(y);
    y += 24;
    items.forEach(it => {
        drawRow(it.nama, 'Rp' + Number(it.jumlah).toLocaleString('id-ID'), y, true);
        y += 22;
    });

    y += 2;
    drawDash(y);
    y += 24;
    drawRow('Subtotal', @json(\App\Helpers\Gcs::rupiah($invoice->subtotal)), y); y += 22;
    drawRow('Diskon', @json($invoice->diskon > 0 ? '- ' . \App\Helpers\Gcs::rupiah($invoice->diskon) : '0'), y); y += 16;

    drawDash(y);
    y += 26;
    drawRow('Total Tagihan', @json(\App\Helpers\Gcs::rupiah($invoice->total)), y, true); y += 22;
    drawRow('Metode', @json($metodeText), y); y += 22;
    drawRow('Status', @json(strtoupper($invoice->status)), y, true, @json($isLunas ? '#047857' : '#b45309')); y += 20;
    if (@json(!$isLunas)) {
        drawRow('Batas Bayar', @json($batasBayarText), y, true, '#92400e'); y += 20;
    }

    if (showRek) {
        drawDash(y);
        y += 22;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#18181b';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('Rekening Tujuan Transfer', 240, y);
        y += 20;
        drawRow('Bank', bankName, y, true); y += 20;
        drawRow('No. Rek', bankNo, y, true); y += 20;
        drawRow('A.n.', namaKontak, y, true); y += 16;
    }

    drawDash(y);
    y += 24;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('Ketentuan Golden Combat Sport', 240, y);
    y += 20;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#52525b';
    ctx.font = '11px monospace';
    ketentuanWrapped.forEach((line) => {
        ctx.fillText(line, 28, y);
        y += 17;
    });

    y += 22;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('Terima Kasih', 240, y);
    ctx.font = '11px monospace';
    ctx.fillStyle = '#71717a';
    ctx.fillText(@json($waktuTerbitWib->format('Y-m-d H:i:s') . ' WIB'), 240, y + 19);

    const a = document.createElement('a');
    a.download = 'Struk-' + @json($invoice->no_invoice) + '.png';
    a.href = c.toDataURL('image/png');
    a.click();
});
</script>
@endsection
