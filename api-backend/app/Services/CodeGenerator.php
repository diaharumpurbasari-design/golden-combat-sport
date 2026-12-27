<?php

namespace App\Services;

class CodeGenerator
{
    /**
     * Menghasilkan kode unik non-urut (acak) dengan check digit mod-10
     * agar nomor pendaftaran dan transaksi tidak mudah ditebak (+1).
     */
    public static function generate(string $prefix): string
    {
        $year = now()->format('y');
        $body = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        $checkDigit = self::computeCheckDigit($year . $body);

        return "{$prefix}-{$year}-{$body}-{$checkDigit}";
    }

    public static function registrationNumber(): string
    {
        return self::generate('GCS');
    }

    public static function invoiceNumber(): string
    {
        return self::generate('INV');
    }

    public static function transactionNumber(): string
    {
        return self::generate('PYM');
    }

    public static function trialCode(): string
    {
        return self::generate('TRL');
    }

    /**
     * Validasi check digit pada kode GCS/INV/PYM/TRL.
     */
    public static function isValidCheckDigit(string $code): bool
    {
        if (! preg_match('/^(GCS|INV|PYM|TRL)-(\d{2})-(\d{6})-(\d)$/', strtoupper(trim($code)), $matches)) {
            return false;
        }

        $expected = self::computeCheckDigit($matches[2] . $matches[3]);

        return (int) $matches[4] === $expected;
    }

    private static function computeCheckDigit(string $digits): int
    {
        $sum = 0;
        $length = strlen($digits);

        for ($i = 0; $i < $length; $i++) {
            $digit = (int) $digits[$i];
            $weight = ($i % 2 === 0) ? 3 : 1;
            $sum += $digit * $weight;
        }

        return (10 - ($sum % 10)) % 10;
    }
}
