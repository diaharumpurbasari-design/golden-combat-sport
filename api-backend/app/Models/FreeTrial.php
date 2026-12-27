<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FreeTrial extends Model
{
    protected $table = 'free_trials';

    protected $fillable = [
        'trial_code',
        'martial_art_id',
        'child_name',
        'birth_date',
        'child_gender',
        'parent_name',
        'parent_relation',
        'wali_detail',
        'whatsapp',
        'trial_period_start',
        'trial_period_end',
        'max_sessions',
        'status',
        'promo_sent_at',
        'source',
    ];

    public function martialArt()
    {
        return $this->belongsTo(MartialArt::class);
    }
}
