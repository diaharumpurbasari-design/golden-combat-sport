@props(['nomor', 'tanggal' => null])
<form method="POST" action="{{ route('cek-status') }}" class="d-flex">
    @csrf
    <input type="hidden" name="mode" value="siapkan">
    <input type="hidden" name="q" value="{{ $nomor }}">
    @if ($tanggal)
        <input type="hidden" name="tanggal_lahir" value="{{ $tanggal }}">
    @endif
    <button type="submit" {{ $attributes }}>{{ $slot }}</button>
</form>
