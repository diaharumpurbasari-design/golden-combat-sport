<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ActivityLog extends Model
{
    protected $table = 'activity_logs';
    protected $fillable = [
        'admin_id',
        'admin_name',
        'action_type',
        'reference_number',
        'summary',
        'reason',
        'result_status',
    ];
}
