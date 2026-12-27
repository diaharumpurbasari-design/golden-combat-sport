<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentUploadLog extends Model
{
    protected $table = 'payment_upload_logs';
    protected $fillable = [
        'payment_id',
        'version_number',
        'file_path',
        'uploaded_by',
        'note',
    ];
}
