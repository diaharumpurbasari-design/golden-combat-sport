<?php

namespace App\View;

use Illuminate\View\Compilers\BladeCompiler;
use RuntimeException;

/** Windows dapat menolak rename ketika pekerja lain baru saja membuka hasil kompilasi. */
class WindowsBladeCompiler extends BladeCompiler
{
    public function compile($path = null)
    {
        $path ??= $this->getPath();
        $compiled = $this->getCompiledPath($path);
        $this->ensureCompiledDirectoryExists($compiled);
        $lock = fopen($compiled.'.lock', 'c');
        try {
            if (! $lock || ! flock($lock, LOCK_EX)) {
                throw new RuntimeException('Tidak dapat mengunci cache tampilan.');
            }
            clearstatcache(true, $compiled);
            if ($this->isExpired($path)) {
                parent::compile($path);
            }
        } finally {
            if ($lock) {
                fclose($lock);
            }
        }
    }
}
