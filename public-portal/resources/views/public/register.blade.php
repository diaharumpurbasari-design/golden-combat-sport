@extends('layouts.app')

@section('title', $isTrial ? 'Coba Latihan Gratis' : 'Daftar Jadi Siswa')
@section('cta_mode', 'none')

@section('content')
<section class="section" style="padding-top:3.2rem">
    <div class="gcs-container" style="max-width:880px">
        <div class="eyebrow">{{ $isTrial ? 'Coba Gratis' : 'Pendaftaran Anggota' }}</div>
        <h1 class="section-title">{{ $isTrial ? 'Coba Latihan Gratis' : 'Daftar Jadi Siswa' }}<br><span class="hl-box">Golden Combat Sport</span></h1>
        <p class="muted mt-3 mb-4" style="font-size:.92rem">{{ $isTrial ? 'Isi data anak, orang tua/wali, dan jadwal latihan gratis (maksimal 3x pertemuan). Nomor pendaftaran langsung terbit setelah dikirim.' : 'Isi data anak, orang tua/wali, dan paket latihan di bawah ini. Tagihan otomatis terbit dan hanya pembayaran yang perlu diverifikasi admin.' }}</p>

        @if ($errors->any())
            <x-alert type="danger">{{ $errors->first() }}</x-alert>
        @endif
        @if (session('error'))
            <x-alert type="danger">{{ session('error') }}</x-alert>
        @endif

        <div class="form-shell gcs-form">
            <div class="stepper" aria-label="Langkah pendaftaran">
                <div class="s active" data-step-tab><span class="n">1</span><span class="t">Data Anak</span></div>
                <div class="line" data-step-line><i></i></div>
                <div class="s" data-step-tab><span class="n">2</span><span class="t">Data Orang Tua</span></div>
                <div class="line" data-step-line><i></i></div>
                <div class="s" data-step-tab><span class="n">3</span><span class="t">Program</span></div>
            </div>

            <form id="regForm" method="POST" action="{{ route('register.store') }}" novalidate data-once data-registrasi="{{ $registrasi->harga ?? 0 }}">
                @csrf
                <input type="hidden" name="tipe" value="{{ $isTrial ? 'free_trial' : 'reguler' }}">

                {{-- ============ LANGKAH 1: DATA ANAK ============ --}}
                <div class="form-step active">
                    <h2 class="step-title"><span class="n">01</span> Data Anak</h2>
                    <div class="row">
                        <div class="col-12"><x-form-input name="nama_lengkap" label="Nama Lengkap" :required="true" placeholder="Nama lengkap anak" /></div>

                        <div class="col-12 mb-3">
                            <label class="form-label">Jenis Kelamin <span class="req">*</span></label>
                            <div class="opt-grid @error('jenis_kelamin') is-invalid @enderror" style="grid-template-columns:1fr 1fr">
                                @foreach (['Laki-laki', 'Perempuan'] as $jk)
                                    <label class="opt">
                                        <input type="radio" name="jenis_kelamin" value="{{ $jk }}" required @checked(old('jenis_kelamin') === $jk)>
                                        <span class="box"><strong>{{ $jk }}</strong></span>
                                    </label>
                                @endforeach
                            </div>
                            @error('jenis_kelamin')<div class="invalid-feedback">{{ $message }}</div>@enderror
                        </div>

                        <div class="col-md-6"><x-form-input name="tempat_lahir" label="Tempat Lahir" :required="true" placeholder="Kota kelahiran" /></div>
                        <div class="col-md-6">
                            <x-form-input name="tanggal_lahir" type="date" label="Tanggal Lahir" :required="true" :max="date('Y-m-d')" />
                            <div id="agePreview" class="form-text fw-semibold text-dark" style="margin-top:-10px;margin-bottom:10px;display:none"></div>
                        </div>

                        <div class="col-12"><div class="form-label mt-1" style="font-size:.95rem">Alamat Lengkap</div></div>
                        <div class="col-12"><x-form-input name="jalan" label="Nama Jalan" :required="true" placeholder="Nama jalan" /></div>
                        <div class="col-md-4"><x-form-input name="nomor_rumah" label="Nomor Rumah" :required="true" placeholder="No. 12" /></div>
                        <div class="col-6 col-md-4"><x-form-input name="rt" label="RT" :required="true" placeholder="001" maxlength="5" /></div>
                        <div class="col-6 col-md-4"><x-form-input name="rw" label="RW" :required="true" placeholder="002" maxlength="5" /></div>
                        <div class="col-md-6"><x-form-input name="kelurahan" label="Kelurahan/Desa" :required="true" placeholder="Kelurahan/Desa" /></div>
                        <div class="col-md-6"><x-form-input name="kecamatan" label="Kecamatan" :required="true" placeholder="Kecamatan" /></div>
                        <div class="col-md-6"><x-form-input name="kota" label="Kabupaten/Kota" :required="true" placeholder="Kabupaten/Kota" /></div>
                        <div class="col-md-6 mb-3">
                            <label for="provinsi" class="form-label">Provinsi <span class="req">*</span></label>
                            <input type="text" name="provinsi" id="provinsi" value="{{ old('provinsi') }}" class="form-control @error('provinsi') is-invalid @enderror" placeholder="Ketik nama provinsi (contoh: DKI Jakarta)" required autocomplete="off">
                            @error('provinsi')<div class="invalid-feedback">{{ $message }}</div>@enderror
                        </div>
                        <div class="col-md-4"><x-form-input name="kode_pos" label="Kode Pos" :required="true" placeholder="12345" maxlength="5" inputmode="numeric" hint="5 digit angka" /></div>

                        <div class="col-12 mb-2">
                            <label for="riwayat_kesehatan" class="form-label">Riwayat Kesehatan/Alergi <span class="muted fw-normal">(opsional)</span></label>
                            <textarea name="riwayat_kesehatan" id="riwayat_kesehatan" rows="3" class="form-control @error('riwayat_kesehatan') is-invalid @enderror" placeholder="Riwayat kesehatan atau alergi anak">{{ old('riwayat_kesehatan') }}</textarea>
                            <div class="form-text">Contoh: asma, alergi, cedera. Tulis "Tidak ada" jika tidak ada.</div>
                            @error('riwayat_kesehatan')<div class="invalid-feedback">{{ $message }}</div>@enderror
                        </div>
                    </div>
                    <div class="form-nav">
                        <a href="{{ route('home') }}" class="muted" style="font-size:.85rem">&larr; Batal</a>
                        <button type="button" class="btn-gcs" data-next>Lanjut <i class="bi bi-arrow-right"></i></button>
                    </div>
                </div>

                {{-- ============ LANGKAH 2: ORANG TUA ============ --}}
                <div class="form-step">
                    <h2 class="step-title"><span class="n">02</span> Data Orang Tua/Wali</h2>
                    <x-form-input name="nama_ortu" label="Nama" :required="true" placeholder="Nama lengkap orang tua atau wali" />
                    <x-form-input name="whatsapp" label="Nomor WhatsApp" :required="true" placeholder="Contoh: 081807851183" inputmode="numeric" hint="Hanya angka, tanpa spasi atau tanda hubung. Admin akan menghubungi lewat nomor ini." />
                    <x-form-input name="instagram" label="Instagram (opsional)" placeholder="@username" />
                    <div class="form-nav">
                        <button type="button" class="btn-gcs-light" data-prev><i class="bi bi-arrow-left"></i> Kembali</button>
                        <button type="button" class="btn-gcs" data-next>Lanjut <i class="bi bi-arrow-right"></i></button>
                    </div>
                </div>

                {{-- ============ LANGKAH 3: PROGRAM & PERSETUJUAN ============ --}}
                <div class="form-step">
                    <h2 class="step-title"><span class="n">03</span> Program dan Persetujuan</h2>

                    @php($activePrograms = $programs->filter(fn ($p) => $p->isAktif())->values())
                    @if ($activePrograms->count() <= 1 && $activePrograms->isNotEmpty())
                        @php($onlyProgram = $activePrograms->first())
                        <input type="hidden" name="program_id" value="{{ $onlyProgram->id }}" data-nama="{{ $onlyProgram->nama }}">
                        <div class="mb-4">
                            <label class="form-label d-block mb-1">Program Latihan</label>
                            <div class="d-inline-flex align-items-center gap-2 px-3 py-2 rounded-pill" style="background:#fffbeb;border:1.5px solid #facc15;font-weight:700;font-size:.9rem;color:#111">
                                <span style="width:8px;height:8px;border-radius:999px;background:#16a34a;display:inline-block"></span>
                                {{ $onlyProgram->nama }}
                                <span class="badge rounded-pill" style="background:#111;color:#facc15;font-size:.68rem;font-weight:600;padding:.25em .6em">Aktif</span>
                            </div>
                        </div>
                    @else
                        <div class="mb-4">
                            <label class="form-label">Pilih Program <span class="req">*</span></label>
                            <div class="opt-grid @error('program_id') is-invalid @enderror">
                                @foreach ($activePrograms as $program)
                                    <label class="opt">
                                        <input type="radio" name="program_id" value="{{ $program->id }}" data-nama="{{ $program->nama }}"
                                            required
                                            @checked((int) old('program_id', $programDipilih?->id) === $program->id)>
                                        <span class="box">
                                            <strong>{{ $program->nama }}</strong>
                                            <small>Tersedia</small>
                                        </span>
                                    </label>
                                @endforeach
                            </div>
                            @error('program_id')<div class="invalid-feedback">{{ $message }}</div>@enderror
                        </div>
                    @endif

                    @unless ($isTrial)
                        <div class="mb-4">
                            <label class="form-label">Pilih Paket Latihan <span class="req">*</span></label>
                            <div class="opt-grid @error('paket') is-invalid @enderror" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
                                @foreach ($paketList as $paket)
                                    <label class="opt">
                                        <input type="radio" name="paket" value="{{ $paket->kode }}" data-nama="{{ $paket->nama }}" data-harga="{{ $paket->harga }}" data-kali="{{ $paket->duaSesi() ? 2 : 1 }}" required
                                            @checked(old('paket', $paketDipilih?->kode) === $paket->kode)>
                                        <span class="box">
                                            <strong>{{ $paket->nama }} — {{ \App\Helpers\Gcs::rupiah($paket->harga) }}/bln</strong>
                                            <small>{{ $paket->deskripsi }}</small>
                                        </span>
                                    </label>
                                @endforeach
                            </div>
                            @error('paket')<div class="invalid-feedback">{{ $message }}</div>@enderror
                        </div>
                    @else
                        <input type="hidden" name="paket" value="">
                    @endunless

                    @if ($jadwalList->isNotEmpty())
                        <div class="mb-4" data-sesi-wrap>
                            <label for="jadwal_id" class="form-label">Sesi latihan yang diinginkan <span class="muted fw-normal">(opsional)</span></label>
                            <select name="jadwal_id" id="jadwal_id" class="form-select @error('jadwal_id') is-invalid @enderror">
                                <option value="">Pilih sesi latihan</option>
                                @foreach ($jadwalList as $j)
                                    @php($sisa = $j->kuota === null ? null : max(0, $j->kuota - $j->reservasi_count))
                                    <option value="{{ $j->id }}" @disabled($sisa === 0) @selected($sisa !== 0 && (int) old('jadwal_id') === $j->id)>{{ $j->hari }}, {{ $j->rentang }}{{ $sisa === null ? '' : ($sisa ? " · Sisa $sisa tempat" : ' · Penuh') }}</option>
                                @endforeach
                            </select>
                            @error('jadwal_id')<div class="invalid-feedback">{{ $message }}</div>@enderror
                        </div>
                    @endif

                    @unless ($isTrial)
                        <div class="summary-box mb-4">
                            <div class="r"><span>Program</span><strong data-sum-program>-</strong></div>
                            <div class="r"><span>Paket</span><strong data-sum-paket>-</strong></div>
                            <div class="r"><span>Biaya registrasi awal</span><strong data-sum-reg>{{ \App\Helpers\Gcs::rupiah($registrasi->harga ?? 0) }}</strong></div>
                            <div class="r total"><span>Total pembayaran pertama</span><span data-sum-total>-</span></div>
                        </div>
                    @endunless

                    <div class="form-check mb-2">
                        <input class="form-check-input @error('setuju') is-invalid @enderror" type="checkbox" name="setuju" id="setuju" value="1" required @checked(old('setuju')) style="border:1.5px solid #52525b">
                        <label class="form-check-label" for="setuju" style="font-size:.84rem">Saya mengonfirmasi bahwa saya adalah orang tua/wali dari anak yang didaftarkan di Golden Combat Sport dan menyetujui data ini dipakai untuk keperluan pendaftaran. <span style="color:#dc2626;font-weight:700">* (Wajib dicentang)</span></label>
                        @error('setuju')<div class="invalid-feedback">{{ $message }}</div>@enderror
                    </div>

                    <div class="form-nav">
                        <button type="button" class="btn-gcs-light" data-prev><i class="bi bi-arrow-left"></i> Kembali</button>
                        <button type="submit" class="btn-gcs lg">Kirim Pendaftaran <i class="bi bi-arrow-up-right"></i></button>
                    </div>
                </div>
            </form>
        </div>
    </div>
</section>
<script>
(function () {
    const form = document.getElementById('regForm');
    if (!form) return;

    const dobInput = form.querySelector('input[name="tanggal_lahir"]');
    const ageBox = document.getElementById('agePreview');
    const DRAFT_KEY = 'gcs_register_{{ $isTrial ? 'free_trial' : 'reguler' }}';

    function updateAge() {
        if (!dobInput || !ageBox) return;
        const val = dobInput.value;
        if (!val) {
            ageBox.style.display = 'none';
            ageBox.textContent = '';
            return;
        }
        const dob = new Date(val);
        const today = new Date();
        if (isNaN(dob.getTime())) return;
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
        if (age >= 0 && age <= 100) {
            ageBox.textContent = 'Umur tercatat otomatis: ' + age + ' tahun';
            ageBox.style.display = 'block';
        } else {
            ageBox.style.display = 'none';
        }
    }

    function saveDraft() {
        try {
            const data = {};
            form.querySelectorAll('input, select, textarea').forEach(el => {
                if (!el.name || el.name === '_token' || el.type === 'hidden') return;
                if (el.type === 'radio' || el.type === 'checkbox') {
                    if (el.checked) data[el.name] = el.value;
                } else {
                    data[el.name] = el.value;
                }
            });
            sessionStorage.setItem(DRAFT_KEY, JSON.stringify(data));
        } catch (e) {}
    }

    function restoreDraft() {
        try {
            const raw = sessionStorage.getItem(DRAFT_KEY);
            if (!raw) return;
            const data = JSON.parse(raw);
            Object.entries(data).forEach(([name, val]) => {
                const els = form.querySelectorAll('[name="' + name + '"]');
                if (!els.length) return;
                const first = els[0];
                if (first.type === 'radio') {
                    els.forEach(r => { if (r.value === String(val) && !r.disabled) r.checked = true; });
                } else if (first.type === 'checkbox') {
                    first.checked = Boolean(val);
                } else if (first.tagName === 'SELECT' && !first.value) {
                    if (Array.from(first.options).some(o => !o.disabled && o.value === val)) first.value = val;
                } else if (!first.value) {
                    first.value = val;
                }
            });
        } catch (e) {}
    }

    @unless (session()->hasOldInput())
        restoreDraft();
    @endunless
    updateAge();
    if (dobInput) dobInput.addEventListener('change', updateAge);
    form.addEventListener('input', saveDraft);
    form.addEventListener('change', saveDraft);
    form.addEventListener('submit', saveDraft);
})();
</script>
@endsection
