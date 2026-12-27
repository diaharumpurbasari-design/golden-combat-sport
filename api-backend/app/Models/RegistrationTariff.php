<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RegistrationTariff extends Model
{
    use HasFactory;

    protected $table = 'registration_tariffs';

    protected $fillable = [
        'name',
        'amount',
        'effective_date',
        'is_active',
        'notes',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'effective_date' => 'date',
        'is_active' => 'boolean',
    ];
}
