<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MartialArt extends Model
{
    protected $table = 'martial_arts';

    protected $fillable = ['name', 'is_active'];

    public function packages(): HasMany
    {
        return $this->hasMany(Package::class, 'martial_art_id');
    }
}
