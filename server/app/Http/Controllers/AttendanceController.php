<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Attendance;
use App\Services\AccountEventMailer;
use App\Support\HourLimits;
use App\Support\ManualDtrEntry;
use App\Support\WorkSchedule;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class AttendanceController extends Controller
{
    // 1. Clock In
    public function clockIn(Request $request)
    {
        $user = $request->user();

        // 1. PREVENT DOUBLE CLOCK-INS (cheap pre-check; re-checked under lock below)
        $activeRecord = \App\Models\Attendance::where('user_id', $user->id)
            ->whereNull('time_out')
            ->whereNull('rendered_hour_event_id')
            ->first();

        if ($activeRecord) {
            return response()->json(['message' => 'You are already clocked in. Clock out of this shift before starting the next one.'], 422);
        }

        $suspension = \App\Models\DisciplinaryRecord::activeSuspension($user->id);
        if ($suspension) {
            return response()->json([
                'message' => $suspension->suspensionNotice(),
            ], 403);
        }

        $now = Carbon::now();
        $scheduleDenial = WorkSchedule::denialMessage($user->id, $now, 'in');
        if ($scheduleDenial) {
            return response()->json(['message' => $scheduleDenial], 403);
        }

        $limitDenial = HourLimits::jsonDenial($user->id, $now);
        if ($limitDenial) {
            return $limitDenial;
        }

        $shift = WorkSchedule::matchingShift($user->id, $now, 'in');

        // Per-user lock: lockForUpdate alone cannot serialize inserts when no open row exists yet.
        try {
            $attendance = Cache::lock('attendance-open:'.$user->id, 10)->block(5, function () use ($user, $request, $now, $shift) {
                $stillOpen = \App\Models\Attendance::where('user_id', $user->id)
                    ->whereNull('time_out')
                    ->whereNull('rendered_hour_event_id')
                    ->first();

                if ($stillOpen) {
                    return null;
                }

                return \App\Models\Attendance::create([
                    'user_id' => $user->id,
                    'time_in' => $now,
                    'schedule_id' => $shift?->id,
                    'work_type' => $request->work_type ?? 'Unspecified',
                ]);
            });
        } catch (LockTimeoutException) {
            return response()->json(['message' => 'Clock-in is busy. Wait a moment and try again.'], 429);
        }

        if (! $attendance) {
            return response()->json(['message' => 'You are already clocked in. Clock out of this shift before starting the next one.'], 422);
        }

        app(AccountEventMailer::class)->clock($user, 'in', $now, 'Your duty clock-in was recorded.');

        return response()->json([
            'message' => 'Successfully clocked in! Have a great shift.',
            'record' => $attendance,
            'hour_limits' => HourLimits::status($user->id, $now),
        ]);
    }

    // 2. Clock Out
    public function clockOut(Request $request)
    {
        $validated = $request->validate([
            'task_description' => 'required|string'
        ]);

        $user = $request->user();

        // Find the active attendance record
        $attendance = \App\Models\Attendance::where('user_id', $user->id)
            ->whereNull('time_out')
            ->whereNull('rendered_hour_event_id')
            ->latest('time_in')
            ->first();

        if (!$attendance) {
            return response()->json(['message' => 'No active clock-in found.'], 400);
        }

        // Calculate hours and update. Clock-out is the actual time, any moment after clock-in.
        $timeOut = \Carbon\Carbon::now();
        $timeIn = \Carbon\Carbon::parse($attendance->time_in);
        if ($timeOut->lt($timeIn)) {
            return response()->json(['message' => 'Clock out must be after you clock in.'], 422);
        }

        $isJanitorial = strcasecmp((string) ($attendance->attendance_type ?: $attendance->work_type), 'Janitorial') === 0
            || (int) ($attendance->janitorial_group_id ?? 0) > 0;
        $shift = $attendance->schedule_id
            ? \App\Models\Schedule::query()->find($attendance->schedule_id)
            : null;
        if (! $isJanitorial && $shift) {
            $timeOut = \App\Support\DutyHours::cappedClockOut($timeIn, $timeOut, $shift);
        }
        $office = trim((string) ($user->profile?->assigned_office ?? ''));
        $hours = $isJanitorial
            ? \App\Support\DutyHours::rawHours($timeIn, $timeOut)
            : \App\Support\DutyHours::creditedHours($timeIn, $timeOut, $office);
        $fit = HourLimits::fitHours($user->id, $hours, $timeOut, (int) $attendance->id);
        if ($fit['allowed'] <= 0) {
            return response()->json([
                'message' => $fit['denial'] ?? 'No hours remain under your weekly or monthly limit.',
                'hour_limits' => HourLimits::status($user->id, $timeOut, (int) $attendance->id),
            ], 403);
        }

        $attendance->update([
            'time_out' => $timeOut,
            'task_description' => $validated['task_description'],
            'rendered_hours' => $fit['allowed'],
            'computed_hours' => $fit['allowed'],
            'status' => 'approved',
        ]);

        $message = 'Successfully clocked out!';
        if ($fit['capped'] && $fit['message']) {
            $message .= ' ' . $fit['message'];
        }

        app(AccountEventMailer::class)->clock($user, 'out', $timeOut, $message);

        return response()->json([
            'message' => $message,
            'data' => $attendance,
            'hour_limits' => HourLimits::status($user->id, $timeOut),
        ]);
    }

    // 3. Get the logged-in student's personal attendance history
    public function myHistory(Request $request)
    {
        $query = \App\Models\Attendance::where('user_id', $request->user()->id);

        // If the frontend sends a start date, filter it
        if ($request->has('start') && $request->start != '') {
            $query->whereDate('time_in', '>=', $request->start);
        }

        // If the frontend sends an end date, filter it
        if ($request->has('end') && $request->end != '') {
            $query->whereDate('time_in', '<=', $request->end);
        }

        $history = $query->orderBy('time_in', 'desc')->get()
            ->filter(fn ($record) => $record->isNormalClockIn())
            ->values();

        return response()->json([
            'history' => $history,
            'duty_deduction_hours' => \App\Models\DisciplinaryRecord::dutyDeductionHours(
                $request->user()->id,
                $request->filled('start') ? $request->start : null,
                $request->filled('end') ? $request->end : null,
            ),
        ]);
    }

    /** Official monthly DTR for one working student. Supervisors only see students in their departments. */
    public function studentHistory(Request $request, $id)
    {
        $actor = $request->user()->loadMissing('profile');
        if (!in_array($actor->role, ['Supervisor', 'WSPO Staff', 'Super Admin'], true)) {
            return response()->json(['message' => 'You cannot view a student DTR.'], 403);
        }

        $accounts = app(\App\Http\Controllers\UserController::class);
        $studentQuery = \App\Models\User::with('profile');
        if ($actor->role === 'Super Admin') {
            $studentQuery->withTrashed();
        }
        $accounts->constrainSchedulableStudents($studentQuery);
        $student = $studentQuery->findOrFail($id);

        if ($accounts->usesSupervisorScope($actor) && !$accounts->supervisorCanAccessStudent($actor, $student)) {
            return response()->json(['message' => 'You can only view DTRs for working students in your department.'], 403);
        }

        $query = \App\Models\Attendance::where('user_id', $student->id)
            ->whereNull('rendered_hour_event_id');

        if ($request->filled('start')) {
            $query->whereDate('time_in', '>=', $request->start);
        }
        if ($request->filled('end')) {
            $query->whereDate('time_in', '<=', $request->end);
        }

        $office = $accounts->placementOffice($student);
        $supervisors = $accounts->supervisorNamesForOffice($office);

        return response()->json([
            'student' => [
                'id' => $student->id,
                'name' => $student->name,
                'profile' => $student->profile,
                'department_supervisors' => $supervisors,
                'account_deleted' => $student->trashed(),
            ],
            'history' => $query->orderBy('time_in', 'desc')->get()
                ->filter(fn ($record) => $record->isNormalClockIn())
                ->values(),
            'duty_deduction_hours' => \App\Models\DisciplinaryRecord::dutyDeductionHours(
                $student->id,
                $request->filled('start') ? $request->start : null,
                $request->filled('end') ? $request->end : null,
            ),
        ]);
    }

    // 4. Admin View: Get EVERYONE'S attendance
    // Fetch all attendance records for the Admin/Supervisor Dashboard
    public function index(Request $request)
    {
        $query = $this->monitorQuery($request)->orderBy('created_at', 'desc');

        // Optional: Filter by specific date if passed from React
        if ($request->has('date') && $request->date !== '') {
            $query->whereDate('time_in', $request->date);
        }

        $records = $query->get();
        return response()->json($records);
    }

    // Dates that still have timed-out records waiting for a supervisor decision.
    public function pendingDates(Request $request)
    {
        $rows = $this->pendingApprovalQuery($this->monitorQuery($request))
            ->selectRaw('DATE(time_in) as attendance_date, COUNT(*) as pending_count')
            ->groupByRaw('DATE(time_in)')
            ->orderByDesc('attendance_date')
            ->get();

        return response()->json($rows->map(fn ($row) => [
            'date' => Carbon::parse($row->attendance_date)->toDateString(),
            'count' => (int) $row->pending_count,
        ])->values());
    }

    private function monitorQuery(Request $request)
    {
        $user = $request->user();

        $query = Attendance::query()->visibleTo($user->role)->withoutMissedLogins();

        $accounts = app(\App\Http\Controllers\UserController::class);
        if ($accounts->usesSupervisorScope($user)) {
            $areas = $accounts->supervisedOfficeAreas($user);
            if ($areas === []) {
                $query->whereRaw('0 = 1');
            } else {
                $query->whereHas('user', function ($owner) use ($areas, $accounts) {
                    $accounts->constrainPlacedIn($owner, $areas);
                });
            }
        }

        return $query;
    }

    private function pendingApprovalQuery($query)
    {
        return $query
            ->whereNotNull('time_out')
            ->whereRaw("LOWER(COALESCE(status, '')) NOT IN ('accepted', 'approved', 'rejected', 'anomaly')");
    }

    // 5. Admin View: Export to CSV (Excel)
    public function export(Request $request)
    {
        $fileName = 'WSPO_Timesheet_Export_' . date('Y-m-d') . '.csv';

        // Eager load the user AND their student profile for complete data
        $attendances = Attendance::query()->visibleTo($request->user()->role)->withoutMissedLogins()->orderBy('time_in', 'desc')->get();

        $headers = array(
            "Content-type"        => "text/csv",
            "Content-Disposition" => "attachment; filename=$fileName",
            "Pragma"              => "no-cache",
            "Cache-Control"       => "must-revalidate, post-check=0, pre-check=0",
            "Expires"             => "0"
        );

        $columns = ['Student Name', 'Student ID', 'Assigned Office', 'Time In', 'Time Out', 'Rendered Hours', 'Status'];

        $callback = function () use ($attendances, $columns) {
            $file = fopen('php://output', 'w');

            // Add University & Office Headers
            fputcsv($file, ['Filamer Christian University, Inc.']);
            fputcsv($file, ['Working Students Program Office - WoSPIS System']);
            fputcsv($file, ['Generated on: ' . now()->format('F j, Y, g:i a')]);
            fputcsv($file, []); // Blank row for spacing

            // Add Table Columns
            fputcsv($file, $columns);

            // Populate Data
            foreach ($attendances as $record) {
                $row['Student Name'] = $record->user->fullname;
                $row['Student ID'] = $record->user->profile->student_id_number ?? 'N/A';
                $row['Assigned Office'] = $record->user->profile->assigned_office ?? 'N/A';
                $row['Time In'] = $record->time_in
                    ? \Carbon\Carbon::parse($record->time_in)->timezone(config('app.timezone'))->format('M j, Y g:i A')
                    : '';
                $row['Time Out'] = $record->time_out
                    ? \Carbon\Carbon::parse($record->time_out)->timezone(config('app.timezone'))->format('M j, Y g:i A')
                    : 'Active Shift';
                $row['Rendered Hours'] = $record->rendered_hours ?? '-';
                $row['Status'] = $record->status;

                fputcsv($file, array(
                    $row['Student Name'],
                    $row['Student ID'],
                    $row['Assigned Office'],
                    $row['Time In'],
                    $row['Time Out'],
                    $row['Rendered Hours'],
                    $row['Status']
                ));
            }

            fclose($file);
        };

        // Accounting: Log the export activity
        DB::table('logs')->insert([
            'user_id' => $request->user()->id,
            'activity' => "Exported Timesheet Records to Excel/CSV",
            'created_at' => now(),
        ]);

        return response()->stream($callback, 200, $headers);
    }

    public function allHistory(Request $request)
    {
        $user = $request->user();

        // Fetch attendances and include the user's name and profile data
        $query = \App\Models\Attendance::query()->visibleTo($user->role)->withoutMissedLogins()->orderBy('time_in', 'desc');

        // If it is a Supervisor, strictly filter to show only their department's students
        if ($user->role === 'Supervisor' && $user->department_id) {
            $departmentId = $user->department_id;
            $query->whereHas('user.profile', function($q) use ($departmentId) {
                $q->where('department_id', $departmentId);
            });
        }

        // Return the paginated data!
        return response()->json($query->paginate(15));
    }

    // Accept or reject a student's timesheet after they have timed out (department supervisor only)
    public function approve(Request $request, $id)
    {
        $user = $request->user()->loadMissing('profile');

        $accounts = app(\App\Http\Controllers\UserController::class);
        if (!$accounts->usesSupervisorScope($user) && !$accounts->isWspoDepartmentSupervisor($user)) {
            return response()->json(['message' => 'Only department supervisors can accept or reject attendance.'], 403);
        }

        $decision = $request->input('status', 'accepted');
        if (!in_array($decision, ['accepted', 'rejected'], true)) {
            return response()->json(['message' => 'Choose accepted or rejected.'], 422);
        }

        $attendance = \App\Models\Attendance::with('user.profile')->findOrFail($id);
        if ($attendance->isMissedDutyLogin()) {
            return response()->json(['message' => 'A missed login is an anomaly and is not a timesheet to accept or reject.'], 422);
        }
        if (!$attendance->time_out) {
            return response()->json(['message' => 'The student must time out for the day before this record can be accepted or rejected.'], 422);
        }

        if (!$attendance->user || !$accounts->supervisorCanAccessStudent($user, $attendance->user)) {
            return response()->json(['message' => 'You can only review attendance for students in your department.'], 403);
        }

        $attendance->update([
            'status' => $decision
        ]);

        $verb = $decision === 'accepted' ? 'accepted' : 'rejected';
        \App\Models\Notification::create([
            'user_id' => $attendance->user_id,
            'title' => 'Timesheet ' . ucfirst($verb),
            'message' => 'Your timesheet for ' . \Carbon\Carbon::parse($attendance->time_in)->format('M d') . ' has been ' . $verb . ' by your supervisor.'
        ]);

        return response()->json(['message' => 'Timesheet ' . $verb . ' successfully!']);
    }

    /** Supervisor records one or more closed shifts on a student's DTR. */
    public function storeManual(Request $request)
    {
        $supervisor = $this->departmentSupervisor($request);
        if ($supervisor instanceof \Illuminate\Http\JsonResponse) {
            return $supervisor;
        }

        if ($request->exists('shifts')) {
            $validated = $request->validate([
                'user_id' => 'required|integer',
                'shifts' => 'required|array|min:1|max:10',
                'shifts.*.date' => 'required|date_format:Y-m-d',
                'shifts.*.time_in' => ['required', 'regex:/^\d{2}:\d{2}$/'],
                'shifts.*.time_out' => ['required', 'regex:/^\d{2}:\d{2}$/'],
                'task_description' => 'nullable|string|max:1000',
            ]);
            $shifts = array_values($validated['shifts']);
        } else {
            $validated = $request->validate([
                'user_id' => 'required|integer',
                'date' => 'required|date_format:Y-m-d',
                'time_in' => ['required', 'regex:/^\d{2}:\d{2}$/'],
                'time_out' => ['required', 'regex:/^\d{2}:\d{2}$/'],
                'task_description' => 'nullable|string|max:1000',
            ]);
            $shifts = [[
                'date' => $validated['date'],
                'time_in' => $validated['time_in'],
                'time_out' => $validated['time_out'],
            ]];
        }

        $studentQuery = \App\Models\User::with('profile');
        app(\App\Http\Controllers\UserController::class)->constrainSchedulableStudents($studentQuery);
        $student = $studentQuery->findOrFail($validated['user_id']);
        if (!$this->canEditStudentTimes($supervisor, $student)) {
            return response()->json(['message' => $this->dtrAccessMessage($supervisor)], 403);
        }

        $note = trim((string) ($validated['task_description'] ?? ''));
        $multiple = count($shifts) > 1;
        $windows = [];
        foreach ($shifts as $index => $shift) {
            [$timeIn, $timeOut, $error] = ManualDtrEntry::resolveTimes(
                $shift['date'],
                $shift['time_in'],
                $shift['time_out']
            );
            if ($error) {
                return response()->json([
                    'message' => $multiple ? 'Shift '.($index + 1).': '.$error : $error,
                ], 422);
            }

            foreach ($windows as $priorIndex => $window) {
                if ($timeIn->lt($window[1]) && $timeOut->gt($window[0])) {
                    return response()->json([
                        'message' => 'Shift '.($index + 1).' overlaps shift '.($priorIndex + 1).'.',
                    ], 422);
                }
            }

            $windows[] = [$timeIn, $timeOut];
        }

        $createdRows = DB::transaction(function () use ($student, $shifts, $note, $multiple) {
            $rows = [];
            foreach ($shifts as $index => $shift) {
                $created = ManualDtrEntry::createClosedShift(
                    $student,
                    $shift['date'],
                    $shift['time_in'],
                    $shift['time_out'],
                    $note,
                    'accepted',
                );
                if (!$created['ok']) {
                    $message = $created['message'];
                    if ($multiple) {
                        $message = 'Shift '.($index + 1).': '.$message;
                    }
                    throw new HttpResponseException(response()->json(array_filter([
                        'message' => $message,
                        'hour_limits' => $created['hour_limits'] ?? null,
                    ]), $created['status']));
                }
                $rows[] = $created;
            }

            return $rows;
        });

        $records = array_map(fn (array $row) => $row['attendance'], $createdRows);
        $last = $createdRows[array_key_last($createdRows)];
        $count = count($records);
        $when = collect($records)
            ->map(fn ($attendance) => Carbon::parse($attendance->time_in)->format('M d, Y g:i A')
                .'–'.Carbon::parse($attendance->time_out)->format('g:i A'))
            ->implode('; ');

        \App\Models\Notification::create([
            'user_id' => $student->id,
            'title' => $count === 1 ? 'DTR Times Entered' : 'DTR Shifts Entered',
            'message' => $count === 1
                ? 'Your supervisor entered a time in and time out for '.Carbon::parse($records[0]->time_in)->format('M d, Y').'. The hours are accepted.'
                : 'Your supervisor entered '.$count.' shifts ('.$when.'). The hours are accepted.',
        ]);

        return response()->json([
            'message' => $count === 1
                ? 'Time in and time out saved and accepted on the DTR.'
                : $count.' shifts saved and accepted on the DTR.',
            'record' => $records[0],
            'records' => $records,
            'hour_limits' => $last['hour_limits'],
        ], 201);
    }

    /** Supervisor removes one or more DTR rows. A remark is required. */
    public function destroyManual(Request $request)
    {
        $supervisor = $this->departmentSupervisor($request);
        if ($supervisor instanceof \Illuminate\Http\JsonResponse) {
            return $supervisor;
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1|max:40',
            'ids.*' => 'integer|distinct',
            'remark' => 'required|string|max:1000',
        ]);

        $remark = trim($validated['remark']);
        if (mb_strlen($remark) < 3) {
            return response()->json([
                'message' => 'Enter a remark of at least 3 characters explaining why this DTR is being removed.',
            ], 422);
        }

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $rows = Attendance::with('user.profile')->whereIn('id', $ids)->get();
        if ($rows->count() !== count($ids)) {
            return response()->json(['message' => 'One or more DTR entries could not be found.'], 422);
        }

        if ($rows->pluck('user_id')->unique()->count() !== 1) {
            return response()->json(['message' => 'Remove DTR entries for one student at a time.'], 422);
        }

        $student = $rows->first()->user;
        if (!$student || !$this->canEditStudentTimes($supervisor, $student)) {
            return response()->json(['message' => $this->dtrAccessMessage($supervisor)], 403);
        }

        foreach ($rows as $attendance) {
            if ($attendance->rendered_hour_event_id) {
                return response()->json([
                    'message' => 'Activity attendance is removed by WSPO staff or the group leader from Hours Rendered or Group activities.',
                ], 403);
            }
        }

        $summary = $rows
            ->sortBy(fn (Attendance $attendance) => $attendance->time_in)
            ->map(function (Attendance $attendance) {
                $start = $attendance->time_in ? Carbon::parse($attendance->time_in) : null;
                if (!$start) {
                    return 'an undated entry';
                }
                $label = $start->format('M d, Y g:i A');
                if ($attendance->time_out) {
                    $label .= '–'.Carbon::parse($attendance->time_out)->format('g:i A');
                } else {
                    $label .= ' (no time out)';
                }

                return $label;
            })
            ->implode('; ');

        DB::transaction(function () use ($rows) {
            foreach ($rows as $attendance) {
                $attendance->delete();
            }
        });

        $this->noteDtrRemoval($ids, $remark);

        $count = $rows->count();
        \App\Models\Notification::create([
            'user_id' => $student->id,
            'title' => $count === 1 ? 'DTR Entry Removed' : 'DTR Entries Removed',
            'message' => 'Your supervisor removed '.$count.' duty '.($count === 1 ? 'entry' : 'entries')
                .' ('.$summary.'). Remark: '.$remark,
        ]);

        return response()->json([
            'message' => $count === 1
                ? 'DTR entry removed.'
                : $count.' DTR entries removed.',
            'removed_ids' => $ids,
        ]);
    }

    /** Supervisor corrects both time in and time out on an existing DTR row. */
    public function updateTimes(Request $request, $id)
    {
        $supervisor = $this->departmentSupervisor($request);
        if ($supervisor instanceof \Illuminate\Http\JsonResponse) {
            return $supervisor;
        }

        $validated = $request->validate([
            'date' => 'required|date_format:Y-m-d',
            'time_in' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'time_out' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'task_description' => 'nullable|string|max:1000',
        ]);

        $attendance = \App\Models\Attendance::with('user.profile')->findOrFail($id);
        if ($attendance->rendered_hour_event_id) {
            return response()->json([
                'message' => 'Activity attendance time in and time out are corrected by WSPO staff or the group leader from Hours Rendered or Group activities.',
            ], 403);
        }

        if (!$attendance->user || !$this->canEditStudentTimes($supervisor, $attendance->user)) {
            return response()->json(['message' => $this->dtrAccessMessage($supervisor)], 403);
        }

        [$timeIn, $timeOut, $error] = ManualDtrEntry::resolveTimes($validated['date'], $validated['time_in'], $validated['time_out']);
        if ($error) {
            return response()->json(['message' => $error], 422);
        }

        if (ManualDtrEntry::overlaps((int) $attendance->user_id, $timeIn, $timeOut, (int) $attendance->id)) {
            return response()->json(['message' => 'These times overlap another DTR entry for this student.'], 422);
        }

        $hours = round($timeIn->diffInMinutes($timeOut) / 60, 2);
        $fit = HourLimits::fitHours((int) $attendance->user_id, $hours, $timeIn, (int) $attendance->id);
        if ($fit['allowed'] <= 0 || ($fit['capped'] && $fit['allowed'] < $hours)) {
            return response()->json([
                'message' => $fit['denial']
                    ?? ('These times would exceed the student\'s remaining weekly or monthly hours'
                        . ' (' . HourLimits::hoursLabel($fit['allowed']) . ' hours left).'),
                'hour_limits' => HourLimits::status((int) $attendance->user_id, $timeIn, (int) $attendance->id),
            ], 422);
        }

        $shift = ManualDtrEntry::matchingShift((int) $attendance->user_id, $timeIn);

        $payload = [
            'time_in' => $timeIn,
            'time_out' => $timeOut,
            'schedule_id' => $shift?->id,
            'rendered_hours' => $fit['allowed'],
            'computed_hours' => $fit['allowed'],
            'status' => 'accepted',
            'is_anomaly' => $fit['allowed'] > 8,
            'anomaly_reason' => $fit['allowed'] > 8 ? 'Extended continuous shifts (Exceeded 8 hours).' : null,
        ];

        if ($request->exists('task_description')) {
            $note = trim((string) ($validated['task_description'] ?? ''));
            $payload['task_description'] = $note !== '' ? $note : 'Manually entered by supervisor.';
        }

        $attendance->update($payload);

        \App\Models\Notification::create([
            'user_id' => $attendance->user_id,
            'title' => 'DTR Times Updated',
            'message' => 'Your supervisor updated your time in and time out for ' . $timeIn->format('M d, Y') . '. The hours are accepted.',
        ]);

        return response()->json([
            'message' => 'Time in and time out updated and accepted.',
            'record' => $attendance->fresh(),
            'hour_limits' => HourLimits::status((int) $attendance->user_id, $timeIn),
        ]);
    }

    private function departmentSupervisor(Request $request): \App\Models\User|\Illuminate\Http\JsonResponse
    {
        $user = $request->user()->loadMissing('profile');
        if (!in_array($user->role, ['Supervisor', 'WSPO Staff'], true)) {
            return response()->json(['message' => 'Only staff can enter time in and time out.'], 403);
        }

        return $user;
    }

    private function canEditStudentTimes(\App\Models\User $actor, \App\Models\User $student): bool
    {
        if ($actor->role === 'WSPO Staff') {
            return true;
        }

        return app(\App\Http\Controllers\UserController::class)->supervisorCanAccessStudent($actor, $student);
    }

    private function dtrAccessMessage(\App\Models\User $supervisor): string
    {
        if (app(\App\Http\Controllers\UserController::class)->isWspoDepartmentSupervisor($supervisor)) {
            return 'You can only enter times for working students assigned to your office.';
        }

        return 'You can only enter times for working students in your department.';
    }

    /**
     * Keep the deletion remark on the activity log written when the row is removed.
     *
     * @param  array<int, int>  $ids
     */
    private function noteDtrRemoval(array $ids, string $remark): void
    {
        try {
            ActivityLog::query()
                ->where('action', 'Delete Attendance')
                ->whereIn('record_id', $ids)
                ->get()
                ->each(function (ActivityLog $log) use ($remark) {
                    $description = rtrim((string) $log->description);
                    $description = $description !== '' ? $description : 'DTR entry removed.';
                    if (!str_ends_with($description, '.')) {
                        $description .= '.';
                    }
                    $log->description = $description.' Remark: '.$remark;
                    $log->save();
                });
        } catch (\Throwable $exception) {
            report($exception);
        }
    }
}
