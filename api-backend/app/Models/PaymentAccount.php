<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentAccount extends Model
{
    protected $table = 'payment_accounts';
    protected $fillable = [
        'method_type',
        'bank_name',
        'account_number',
        'account_holder',
        'instructions',
        'is_primary',
        'is_active',
    ];
}
