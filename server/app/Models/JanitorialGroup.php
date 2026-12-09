<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class JanitorialGroup extends Model
{
    /** One janitorial supervisor may cover at most this many areas. */
    public const MAX_GROUPS = 3;

    /** Members on one janitorial group. */
    public const MAX_MEMBERS = 6;

    /** Department areas one janitorial group may cover. */
    public const MAX_DEPARTMENTS = 3;

    protected $fillable = [
        'department',
        'departments',
        'name',
        'area',
        'supervisor_user_id',
        'immediate_supervisor_user_id',
        'secondary_immediate_supervisor_user_id',
        'tertiary_immediate_supervisor_user_id',
    ];

    protected function casts(): array
    {
        return [
            'departments' => 'array',
        ];
    }

    public function supervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'supervisor_user_id');
    }

    public function immediateSupervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'immediate_supervisor_user_id');
    }

    public function secondaryImmediateSupervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'secondary_immediate_supervisor_user_id');
    }

    public function tertiaryImmediateSupervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'tertiary_immediate_supervisor_user_id');
    }

    /**
     * @return list<string>
     */
    public function departmentList(): array
    {
        $stored = $this->departments;
        if (is_array($stored)) {
            $names = [];
            foreach ($stored as $name) {
                $name = is_string($name) ? trim($name) : '';
                if ($name !== '' && ! in_array($name, $names, true)) {
                    $names[] = $name;
                }
            }
            if ($names !== []) {
                return array_slice($names, 0, self::MAX_DEPARTMENTS);
            }
        }

        $one = trim((string) $this->department);

        return $one === '' ? [] : [$one];
    }

    public function departmentLabel(): string
    {
        return implode(', ', $this->departmentList());
    }

    /**
     * @return list<int>
     */
    public function immediateSupervisorIds(): array
    {
        return array_values(array_unique(array_filter([
            (int) ($this->immediate_supervisor_user_id ?? 0),
            (int) ($this->secondary_immediate_supervisor_user_id ?? 0),
            (int) ($this->tertiary_immediate_supervisor_user_id ?? 0),
        ])));
    }

    public function scopeCoveredByImmediate(Builder $query, int $userId): Builder
    {
        return $query->where(function (Builder $rows) use ($userId) {
            $rows->where('immediate_supervisor_user_id', $userId)
                ->orWhere('secondary_immediate_supervisor_user_id', $userId)
                ->orWhere('tertiary_immediate_supervisor_user_id', $userId);
        });
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'janitorial_group_members', 'group_id', 'user_id')
            ->withTimestamps();
    }

    public function includesStudent(int $userId): bool
    {
        return $this->members()->where('users.id', $userId)->exists();
    }

    public function isSupervisedBy(int $userId): bool
    {
        return (int) $this->supervisor_user_id === $userId;
    }
}
