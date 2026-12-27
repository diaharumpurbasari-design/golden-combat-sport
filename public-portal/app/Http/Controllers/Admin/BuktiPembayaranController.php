<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Pembayaran;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class BuktiPembayaranController extends Controller
{
    public function __invoke(Request $request, Pembayaran $pembayaran, ?int $lampiran = null): BinaryFileResponse
    {
        abort_unless($request->user()?->is_active, 403);
        $path = $lampiran === null
            ? $pembayaran->bukti
            : $pembayaran->buktiTambahan()->findOrFail($lampiran)->file;

        abort_unless($path && preg_match('~\A(?:uploads/)?bukti/([a-zA-Z0-9_-]+\.[a-zA-Z0-9]+)\z~', $path, $match), 404);
        $file = Storage::disk('local')->path('bukti/'.$match[1]);
        // Tetap baca arsip lama sampai berkasnya dipindahkan tanpa mengubah baris database.
        if (! is_file($file) && str_starts_with($path, 'uploads/bukti/')) {
            $file = public_path($path);
        }
        abort_unless(is_file($file) && ! is_link($file), 404);

        $mime = File::mimeType($file);
        $extension = match ($mime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'application/pdf' => 'pdf',
            default => abort(404),
        };

        return response()->file($file, ['Content-Type' => $mime])
            ->setContentDisposition('inline', 'bukti-pembayaran.'.$extension);
    }
}
