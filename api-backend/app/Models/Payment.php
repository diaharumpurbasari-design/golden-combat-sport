<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Payment extends Model
{
    protected $table = 'payments';

    protected $fillable = [
        'transaction_number',
        'invoice_id',
        'payment_account_id',
        'method',
        'amount',
        'payment_date',
        'status',
        'reupload_count',
        'reupload_deadline',
        'rejection_reason',
        'verification_notes',
        'verified_by',
        'verified_at',
    ];

    public function invoice()
    {
        return $this->belongsTo(Invoice::class);
    }

    public function uploadLogs()
    {
        return $this->hasMany(PaymentUploadLog::class);
    }
}
