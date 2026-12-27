<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Package extends Model
{
    protected $table = 'packages';

    protected $fillable = [
        'martial_art_id',
        'code',
        'name',
        'frequency_label',
        'sessions_per_week',
        'monthly_fee',
        'schedule_options',
        'is_active',
    ];

    public function martialArt(): BelongsTo
    {
        return $this->belongsTo(MartialArt::class, 'martial_art_id');
    }
}
