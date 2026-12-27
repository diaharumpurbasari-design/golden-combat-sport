<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Invoice extends Model
{
    protected $table = 'invoices';
    protected $fillable = [
        'invoice_number',
        'registration_id',
        'duration_months',
        'registration_fee',
        'monthly_fee_total',
        'scholarship_percent',
        'scholarship_amount',
        'scholarship_reason',
        'total_amount',
        'confirmed_paid',
        'remaining_amount',
        'status',
        'due_date',
    ];

    public function registration()
    {
        return $this->belongsTo(Registration::class);
    }

    public function payments()
    {
        return $this->hasMany(Payment::class);
    }
}
