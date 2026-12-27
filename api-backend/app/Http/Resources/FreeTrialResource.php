<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FreeTrialResource extends JsonResource
{
    /**
     * Format JSON standar untuk peserta Free Trial GCS.
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'trial_code' => $this->trial_code,
            'child_name' => $this->child_name,
            'birth_date' => $this->birth_date,
            'child_gender' => $this->child_gender,
            'parent_name' => $this->parent_name,
            'parent_relation' => $this->parent_relation,
            'wali_detail' => $this->wali_detail,
            'whatsapp' => $this->whatsapp,
            'trial_period_start' => $this->trial_period_start,
            'trial_period_end' => $this->trial_period_end,
            'max_sessions' => $this->max_sessions,
            'status' => $this->status,
            'promo_sent_at' => $this->promo_sent_at,
            'source' => $this->source,
            'martial_art' => $this->whenLoaded('martialArt'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
