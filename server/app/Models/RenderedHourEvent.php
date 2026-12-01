<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RenderedHourEvent extends Model
{
    public const SPECIAL = 'special_request';

    public const DAILY_CLEANING = 'daily_cleaning';

    public const GENERAL_CLEANING = 'general_cleaning';

    public const DEVOTIONAL = 'devotional';

    public const ASSEMBLY = 'meeting_assembly';

    /** Attendance is required for every student, so these activities are not limited to a group. */
    public static function coversEveryStudent(string $kind): bool
    {
        return in_array($kind, [self::DEVOTIONAL, self::ASSEMBLY], true);
    }

    public const KINDS = [
        self::SPECIAL => ['label' => 'Special request', 'hours' => null],
        self::DAILY_CLEANING => ['label' => 'Daily cleaning', 'hours' => 1, 'window' => 60],
        self::GENERAL_CLEANING => ['label' => 'General cleaning', 'hours' => 5, 'window' => 60],
        self::DEVOTIONAL => ['label' => 'Devotional meeting', 'hours' => 1, 'window' => 60],
        self::ASSEMBLY => ['label' => 'Meeting assembly', 'hours' => 5, 'window' => 60],
    ];

    protected $fillable = [
        'kind',
        'title',
        'event_date',
        'hours',
        'direction',
        'year_level',
        'group_name',
        'group_id',
        'starts_at',
        'ends_at',
        'valid_until',
        'notes',
        'created_by',
    ];

    protected $casts = [
        'event_date' => 'date:Y-m-d',
        'hours' => 'float',
        'year_level' => 'integer',
    ];

    public function entries(): HasMany
    {
        return $this->hasMany(RenderedHourEntry::class, 'event_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function usesAttendance(): bool
    {
        return $this->kind !== self::SPECIAL;
    }

    public function windowMinutes(): int
    {
        return (int) (self::KINDS[$this->kind]['window'] ?? 60);
    }

    public function officialStart(): ?Carbon
    {
        if (!$this->starts_at || !$this->event_date) {
            return null;
        }

        return Carbon::parse($this->event_date->toDateString().' '.substr((string) $this->starts_at, 0, 5));
    }

    /** Official activity end. A student clock-out records the actual time after clock-in. */
    public function officialEnd(): ?Carbon
    {
        if (!$this->ends_at || !$this->event_date) {
            return null;
        }

        return Carbon::parse($this->event_date->toDateString().' '.substr((string) $this->ends_at, 0, 5));
    }

    /**
     * When a meeting assembly is over, live QR codes and passcodes stop.
     * Missing end times fall back to the start plus the credited hours.
     */
    public function assemblyCodesClosed(?Carbon $moment = null): bool
    {
        if ($this->kind !== self::ASSEMBLY) {
            return false;
        }

        $end = $this->officialEnd();
        if (!$end) {
            $start = $this->officialStart();
            if ($start) {
                $minutes = max(60, (int) round(((float) $this->hours) * 60));
                $end = $start->copy()->addMinutes($minutes);
            } elseif ($this->event_date) {
                $end = Carbon::parse($this->event_date->toDateString())->endOfDay();
            }
        }

        if (!$end) {
            return false;
        }

        return ($moment ?? Carbon::now())->greaterThanOrEqualTo($end);
    }

    /** On time through one hour after the official time in. A later clock-in is late. */
    public function statusAt(Carbon $moment): string
    {
        $start = $this->officialStart();
        if (!$start) {
            return 'on_time';
        }

        if ($moment->lt($start)) {
            return 'late';
        }

        $cutoff = $start->copy()->addMinutes($this->windowMinutes());
        if (!$moment->isSameDay($start) || $moment->gt($cutoff)) {
            return 'late';
        }

        return 'on_time';
    }

    /**
     * Students who may be marked for this activity.
     * Grouped activities use the roster saved with the event.
     * Devotional meetings and meeting assemblies include every working student,
     * or one year level when that cohort was selected.
     *
     * @return list<int>
     */
    public function assignedUserIds(): array
    {
        if ($this->kind === self::SPECIAL || $this->kind === self::DAILY_CLEANING || $this->group_id) {
            return $this->entries()->pluck('user_id')->map(fn ($id) => (int) $id)->all();
        }

        $query = User::query();
        app(\App\Http\Controllers\UserController::class)->constrainSchedulableStudents($query);
        if ($this->year_level) {
            $query->whereHas('profile', fn ($profile) => $profile->where('year_level', $this->year_level));
        }

        return $query->pluck('id')->map(fn ($id) => (int) $id)->all();
    }

    public function deltaFor(?string $status): float
    {
        $hours = round((float) $this->hours, 2);
        if ($this->kind === self::SPECIAL) {
            return $this->direction === 'deduct' ? -$hours : $hours;
        }

        // Selected members who scan on time receive this meeting's hours.
        // Absent and late scans are awarded nothing.
        return match ($status) {
            'on_time', RenderedHourEntry::SELECTED => $hours,
            'late', 'absent', RenderedHourEntry::TIMED_IN => 0.0,
            default => 0.0,
        };
    }
}
