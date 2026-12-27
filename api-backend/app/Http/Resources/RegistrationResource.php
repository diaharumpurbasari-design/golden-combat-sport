<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RegistrationResource extends JsonResource
{
    /**
     * Format JSON standar untuk data pendaftaran siswa GCS.
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'registration_number' => $this->registration_number,
            'child_name' => $this->child_name,
            'birth_place' => $this->birth_place,
            'birth_date' => $this->birth_date,
            'child_gender' => $this->child_gender,
            'address' => $this->address,
            'medical_notes' => $this->medical_notes,
            'parent_name' => $this->parent_name,
            'parent_relation' => $this->parent_relation,
            'wali_detail' => $this->wali_detail,
            'whatsapp' => $this->whatsapp,
            'parent_email' => $this->parent_email,
            'parent_instagram' => $this->parent_instagram,
            'schedule' => $this->schedule,
            'source' => $this->source,
            'status' => $this->status,
            'active_until' => $this->active_until?->toDateString(),
            'martial_art' => $this->whenLoaded('martialArt'),
            'package' => $this->whenLoaded('package'),
            'invoice' => $this->whenLoaded('invoice'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
