<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Registration extends Model
{
    use SoftDeletes;

    protected $table = 'registrations';

    protected $fillable = [
        'registration_number',
        'martial_art_id',
        'package_id',
        'free_trial_id',
        'child_name',
        'birth_place',
        'birth_date',
        'child_gender',
        'address',
        'medical_notes',
        'parent_name',
        'parent_relation',
        'wali_detail',
        'whatsapp',
        'parent_email',
        'parent_instagram',
        'schedule',
        'source',
        'status',
        'active_until',
        'created_by',
    ];

    protected $casts = [
        'active_until' => 'date',
    ];

    public function martialArt(): BelongsTo
    {
        return $this->belongsTo(MartialArt::class, 'martial_art_id');
    }

    public function package(): BelongsTo
    {
        return $this->belongsTo(Package::class, 'package_id');
    }

    public function freeTrial(): BelongsTo
    {
        return $this->belongsTo(FreeTrial::class, 'free_trial_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'created_by');
    }

    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class, 'registration_id')->latestOfMany();
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class, 'registration_id');
    }
}
