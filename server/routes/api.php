<?php

use Illuminate\Support\Facades\Route;

use App\Http\Controllers\AuthController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\AttendanceController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\ScheduleController;
use App\Http\Controllers\ScheduleSubmissionController;
use App\Http\Controllers\SecureFileController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\BulletinController;
use App\Http\Controllers\PushSubscriptionController;
use App\Http\Controllers\RequirementController;
use App\Http\Controllers\FinancialController;
use App\Http\Controllers\OfficeController;
use App\Http\Controllers\HolidayController;
use App\Http\Controllers\GoogleCalendarController;
use App\Http\Controllers\SemesterTermController;
use App\Http\Controllers\HourLimitController;
use App\Http\Controllers\ExtraHoursController;
use App\Http\Controllers\WsaEvaluationController;
use App\Http\Controllers\ClassClockInRequestController;
use App\Http\Controllers\ManualAttendanceRequestController;

// =========================================================
// PUBLIC ROUTES
// =========================================================

Route::post('/login', [AuthController::class, 'login']);
Route::post('/login/otp', [AuthController::class, 'requestLoginOtp'])->middleware('throttle:5,1');
Route::post('/login/otp/verify', [AuthController::class, 'verifyLoginOtp'])->middleware('throttle:8,1');
Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/mobile/login', [\App\Http\Controllers\AuthController::class, 'mobileLogin']);
Route::post('/apply', [\App\Http\Controllers\ApplicationController::class, 'publicApply']);
Route::post('/apply/status', [\App\Http\Controllers\ApplicationController::class, 'publicStatus'])->middleware('throttle:8,1');
Route::get('/calendar/{token}.ics', [GoogleCalendarController::class, 'feed'])
    ->where('token', '[A-Za-z0-9]{48}')
    ->middleware('throttle:60,1');
Route::post('/calendar/google/connect', [GoogleCalendarController::class, 'finish'])
    ->middleware('throttle:20,1');


// =========================================================
// PROTECTED ROUTES (Requires valid Sanctum token)
// =========================================================

Route::middleware('auth:sanctum')->group(function () {

    Route::get('/financial/my-compensation', [FinancialController::class, 'myCompensation']);
    Route::get('/financial/my-hours', [\App\Http\Controllers\RenderedHourController::class, 'mine']);

    // --- STAGE 1: WSPO APPLICATION MODULE (Student) ---
    Route::post('/applications', [\App\Http\Controllers\ApplicationController::class, 'store']);
    Route::get('/applications/my-status', [\App\Http\Controllers\ApplicationController::class, 'myApplication']);

    // --- STAGE 5: Discipline & Compliance (Student) ---
    Route::get('/disciplinary/my-records', [\App\Http\Controllers\DisciplinaryController::class, 'myRecords']);
    Route::get('/my-disciplinary-records', [\App\Http\Controllers\DisciplinaryController::class, 'myRecords']);
    Route::post('/disciplinary/{id}/appeal', [\App\Http\Controllers\DisciplinaryController::class, 'submitAppeal']);
    Route::put('/disciplinary/{id}/appeal', [\App\Http\Controllers\DisciplinaryController::class, 'submitAppeal']);

    // =====================================================
    // GENERAL ACCESS (ALL AUTHENTICATED USERS)
    // =====================================================

    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user', [UserController::class, 'me']);

    Route::put('/user', [UserController::class, 'updateSelf']);
    Route::post('/user/change-password', [UserController::class, 'changeTemporaryPassword']);
    Route::post('/user/avatar', [UserController::class, 'uploadAvatar']);
    Route::delete('/user/avatar', [UserController::class, 'removeAvatar']);

    Route::get('/secure-file', [SecureFileController::class, 'show']);

    // =====================================================
    // NOTIFICATIONS (ALL AUTHENTICATED USERS)
    // =====================================================

    Route::get('/push/vapid-public-key', [PushSubscriptionController::class, 'publicKey']);
    Route::post('/push/subscribe', [PushSubscriptionController::class, 'store']);
    Route::delete('/push/subscribe', [PushSubscriptionController::class, 'destroy']);

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::delete('/notifications', [NotificationController::class, 'clearAll']);
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
    Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);

    Route::get('/bulletins/mine', [BulletinController::class, 'mine']);
    Route::post('/bulletins/{bulletin}/dismiss', [BulletinController::class, 'dismiss']);

    // =====================================================
    // CHAT (ALL AUTHENTICATED USERS)
    // =====================================================

    Route::get('/chat/users', [ChatController::class, 'directory']);
    Route::post('/chat/presence', [ChatController::class, 'heartbeat']);
    Route::delete('/chat/presence', [ChatController::class, 'leavePresence']);
    Route::get('/chat/active-now', [ChatController::class, 'activeNow']);
    Route::get('/chat/conversations', [ChatController::class, 'conversations']);
    Route::post('/chat/conversations', [ChatController::class, 'open']);
    Route::post('/chat/groups', [ChatController::class, 'createGroup']);
    Route::post('/chat/conversations/{conversation}/archive', [ChatController::class, 'archive']);
    Route::post('/chat/conversations/{conversation}/restore', [ChatController::class, 'restore']);
    Route::delete('/chat/conversations/{conversation}', [ChatController::class, 'deleteForMe']);
    Route::get('/chat/conversations/{conversation}/messages', [ChatController::class, 'messages']);
    Route::post('/chat/conversations/{conversation}/messages', [ChatController::class, 'send']);
    Route::patch('/chat/conversations/{conversation}/messages/{message}', [ChatController::class, 'updateMessage']);
    Route::delete('/chat/conversations/{conversation}/messages/{message}', [ChatController::class, 'unsendMessage']);
    Route::post('/chat/conversations/{conversation}/typing', [ChatController::class, 'typing']);
    Route::get('/chat/conversations/{conversation}/state', [ChatController::class, 'state']);

    // =====================================================
    // WORKING STUDENT FEATURES
    // =====================================================

    Route::post('/attendance/clock-in', [AttendanceController::class, 'clockIn']);
    Route::get('/attendance/my-year-activities', [\App\Http\Controllers\RenderedHourController::class, 'leaderIndex']);
    Route::get('/attendance/activity-qr', [\App\Http\Controllers\AdvancedAttendanceController::class, 'activityQr']);
    Route::get('/attendance/activity-passcode', [\App\Http\Controllers\AdvancedAttendanceController::class, 'activityPasscode']);
    // WSPO staff or the group's leader may correct activity clock-in / time-out.
    Route::patch('/financial/hour-events/{event}/time', [\App\Http\Controllers\RenderedHourController::class, 'correctTime']);
    Route::patch('/financial/hour-events/{event}/timeout', [\App\Http\Controllers\RenderedHourController::class, 'correctTimeout']);

    Route::post('/attendance/clock-out', [AttendanceController::class, 'clockOut']);

    Route::get('/attendance/my-history', [AttendanceController::class, 'myHistory']);

    Route::get('/attendance/manual-requests/mine', [ManualAttendanceRequestController::class, 'mine']);
    Route::post('/attendance/manual-requests', [ManualAttendanceRequestController::class, 'store']);
    Route::delete('/attendance/manual-requests/{manualAttendanceRequest}', [ManualAttendanceRequestController::class, 'destroy']);

    Route::get('/attendance/class-clock-in-requests/classes', [ClassClockInRequestController::class, 'classes']);
    Route::get('/attendance/class-clock-in-requests/mine', [ClassClockInRequestController::class, 'mine']);
    Route::post('/attendance/class-clock-in-requests', [ClassClockInRequestController::class, 'store']);
    Route::delete('/attendance/class-clock-in-requests/{classClockInRequest}', [ClassClockInRequestController::class, 'destroy']);

    Route::get('/attendance/janitorial-groups', [\App\Http\Controllers\JanitorialGroupController::class, 'index']);
    Route::get('/attendance/janitorial-passcode', [\App\Http\Controllers\AdvancedAttendanceController::class, 'janitorialPasscode']);
    Route::get('/attendance/janitorial-qr', [\App\Http\Controllers\AdvancedAttendanceController::class, 'janitorialQr']);
    Route::get('/attendance/janitorial-reviews', [\App\Http\Controllers\JanitorialReviewController::class, 'index']);
    Route::get('/attendance/janitorial-final-reviews', [\App\Http\Controllers\JanitorialReviewController::class, 'finalIndex']);
    Route::post('/attendance/janitorial-immediate-absence', [\App\Http\Controllers\JanitorialReviewController::class, 'informAbsence']);
    Route::post('/attendance/janitorial-supervisor-absence', [\App\Http\Controllers\JanitorialGroupController::class, 'requestAbsence']);
    Route::get('/attendance/janitorial-member-candidates', [\App\Http\Controllers\JanitorialGroupController::class, 'memberCandidates']);
    Route::post('/attendance/janitorial-groups/{janitorialGroup}/member-requests', [\App\Http\Controllers\JanitorialGroupController::class, 'requestMember']);
    Route::post('/attendance/janitorial-supervision', [\App\Http\Controllers\JanitorialReviewController::class, 'supervisionPhoto']);
    Route::patch('/attendance/janitorial-reviews/{attendance}', [\App\Http\Controllers\JanitorialReviewController::class, 'decide']);
    Route::get('/attendance/janitorial-offline-requests', [\App\Http\Controllers\ManualAttendanceRequestController::class, 'janitorialQueue']);
    Route::patch('/attendance/janitorial-offline-requests/{manualAttendanceRequest}', [\App\Http\Controllers\ManualAttendanceRequestController::class, 'decide']);
    Route::get('/attendance/assembly-year-representatives', [\App\Http\Controllers\AssemblyYearRepresentativeController::class, 'index']);

    Route::get('/holidays', [HolidayController::class, 'index']);
    Route::get('/calendar/google', [GoogleCalendarController::class, 'link']);
    Route::get('/calendar/google/status', [GoogleCalendarController::class, 'status']);
    Route::get('/calendar/google/connect', [GoogleCalendarController::class, 'connect']);
    Route::delete('/calendar/google/connection', [GoogleCalendarController::class, 'disconnect']);

    Route::get('/student/dashboard', [DashboardController::class, 'studentOverview']);

    Route::get('/schedule/my-schedule', [ScheduleController::class, 'mySchedule']);

    Route::get('/my-schedule', [ScheduleController::class, 'mySchedule']);
    Route::get('/my-activities', [ScheduleController::class, 'myActivities']);

    Route::get('/organization-schedules', [ScheduleController::class, 'organization']);

    Route::get('/semester', [SemesterTermController::class, 'show']);
    Route::put('/semester', [SemesterTermController::class, 'update']);

    Route::post('/my-schedule/{id}/request-edit', [ScheduleController::class, 'requestEdit']);

    Route::get('/schedule-submissions', [ScheduleSubmissionController::class, 'mine']);
    Route::post('/schedule-submissions', [ScheduleSubmissionController::class, 'store']);
    Route::delete('/schedule-submissions/{scheduleSubmission}', [ScheduleSubmissionController::class, 'destroy']);

    // =====================================================
    // REQUIREMENT UPLOADS
    // =====================================================

    Route::post('/requirements/upload', [RequirementController::class, 'upload']);

    Route::get('/my-requirements', [RequirementController::class, 'myRequirements']);

    // --- STAGE 3 & 4: Advanced Attendance ---
    Route::post('/attendance/secure-clock-in', [\App\Http\Controllers\AdvancedAttendanceController::class, 'secureClockIn']);
    Route::put('/attendance/secure-clock-out/{id}', [\App\Http\Controllers\AdvancedAttendanceController::class, 'secureClockOut']);
    Route::post('/attendance/janitorial-photo', [\App\Http\Controllers\CleaningProofController::class, 'janitorial']);
    Route::post('/attendance/{id}/cleaning-proof', [\App\Http\Controllers\CleaningProofController::class, 'store']);
    Route::get('/attendance/{id}/cleaning-proof', [\App\Http\Controllers\CleaningProofController::class, 'show']);
    Route::get('/attendance/hours-summary', [\App\Http\Controllers\AdvancedAttendanceController::class, 'getWorkHourSummary']);
    Route::get('/hour-limits', [HourLimitController::class, 'mine']);
    Route::post('/hour-limits/request', [HourLimitController::class, 'requestExtension']);

    // =====================================================
    // SUPERVISOR / WSPO STAFF / SUPER ADMIN
    // =====================================================

    Route::middleware(['role:Supervisor,WSPO Staff,Super Admin'])->group(function () {

        // =================================================
        // ATTENDANCE MONITORING
        // =================================================

        Route::get('/attendance', [AttendanceController::class, 'index']);
        Route::get('/attendance/pending-dates', [AttendanceController::class, 'pendingDates']);

        Route::get('/attendance/all', [AttendanceController::class, 'allHistory']);

        Route::get('/attendance/student/{id}', [AttendanceController::class, 'studentHistory']);

        Route::post('/attendance/manual', [AttendanceController::class, 'storeManual']);
        Route::delete('/attendance/manual', [AttendanceController::class, 'destroyManual']);
        Route::patch('/attendance/{id}/times', [AttendanceController::class, 'updateTimes']);
        Route::get('/attendance/manual-requests', [ManualAttendanceRequestController::class, 'index']);
        Route::patch('/attendance/manual-requests/{manualAttendanceRequest}', [ManualAttendanceRequestController::class, 'decide']);
        Route::get('/attendance/class-clock-in-requests', [ClassClockInRequestController::class, 'index']);
        Route::patch('/attendance/class-clock-in-requests/{classClockInRequest}', [ClassClockInRequestController::class, 'decide']);

        Route::post('/attendance/janitorial-leaders', [\App\Http\Controllers\JanitorialGroupController::class, 'storeLeader']);
        Route::patch('/attendance/janitorial-leaders/{janitorialLeader}', [\App\Http\Controllers\JanitorialGroupController::class, 'updateLeader']);
        Route::patch('/attendance/janitorial-supervisor-absence/{janitorialSupervisorAbsence}', [\App\Http\Controllers\JanitorialGroupController::class, 'decideAbsence']);
        Route::patch('/attendance/janitorial-member-requests/{janitorialMemberRequest}', [\App\Http\Controllers\JanitorialGroupController::class, 'decideMemberRequest']);
        Route::delete('/attendance/janitorial-leaders/{janitorialLeader}', [\App\Http\Controllers\JanitorialGroupController::class, 'destroyLeader']);
        Route::post('/attendance/janitorial-groups', [\App\Http\Controllers\JanitorialGroupController::class, 'store']);
        Route::put('/attendance/janitorial-groups/{janitorialGroup}', [\App\Http\Controllers\JanitorialGroupController::class, 'update']);
        Route::delete('/attendance/janitorial-groups/{janitorialGroup}', [\App\Http\Controllers\JanitorialGroupController::class, 'destroy']);
        Route::put('/attendance/assembly-year-representatives', [\App\Http\Controllers\AssemblyYearRepresentativeController::class, 'upsert']);
        Route::delete('/attendance/assembly-year-representatives/{yearLevel}', [\App\Http\Controllers\AssemblyYearRepresentativeController::class, 'destroy']);

        Route::post('/attendance/generate-token', [\App\Http\Controllers\AdvancedAttendanceController::class, 'generateToken']);
        Route::get('/attendance/passcode', [\App\Http\Controllers\AdvancedAttendanceController::class, 'currentPasscode']);
        Route::get('/attendance/qr-code', [\App\Http\Controllers\AdvancedAttendanceController::class, 'currentQr']);
        Route::get('/attendance/anomalies', [\App\Http\Controllers\AdvancedAttendanceController::class, 'getAnomalyLogs']);
        Route::patch('/attendance/{id}/approve', [AttendanceController::class, 'approve']);
        Route::get('/hour-limits/approvals', [HourLimitController::class, 'index']);
        Route::post('/hour-limits/grant', [HourLimitController::class, 'grant']);
        Route::patch('/hour-limits/approvals/{approval}', [HourLimitController::class, 'decide']);
        Route::get('/extra-hours', [ExtraHoursController::class, 'index']);
        Route::get('/extra-hours/candidates', [ExtraHoursController::class, 'candidates']);
        Route::get('/extra-hours/signatories', [ExtraHoursController::class, 'signatories']);
        Route::get('/extra-hours/meta', [ExtraHoursController::class, 'meta']);
        Route::patch('/extra-hours/{extraHoursRequest}', [ExtraHoursController::class, 'decide']);

        Route::get('/evaluations', [WsaEvaluationController::class, 'index']);
        Route::get('/evaluations/meta', [WsaEvaluationController::class, 'meta']);
        Route::get('/evaluations/candidates', [WsaEvaluationController::class, 'candidates']);
        Route::post('/evaluations', [WsaEvaluationController::class, 'store']);
        Route::post('/evaluations/{wsaEvaluation}/draft', [WsaEvaluationController::class, 'saveDraft']);
        Route::post('/evaluations/{wsaEvaluation}/finalize', [WsaEvaluationController::class, 'finalize']);
        Route::delete('/evaluations/{wsaEvaluation}', [WsaEvaluationController::class, 'destroy']);
        Route::patch('/evaluations/{wsaEvaluation}', [WsaEvaluationController::class, 'decide']);

        // =================================================
        // SCHEDULE MANAGEMENT
        // =================================================

        Route::post('/supervisor-absence', [UserController::class, 'markSupervisorAbsent']);

        Route::get('/schedules', [ScheduleController::class, 'index']);

        Route::post('/schedules', [ScheduleController::class, 'store']);

        Route::put('/schedules/{id}', [ScheduleController::class, 'update']);

        Route::delete('/schedules/bulk', [ScheduleController::class, 'destroyMany']);

        Route::delete('/schedules/{id}', [ScheduleController::class, 'destroy']);

        Route::patch('/schedules/{id}/resolve-request', [ScheduleController::class, 'resolveRequest']);
        Route::get('/schedule-submissions/review', [ScheduleSubmissionController::class, 'review']);
        Route::patch('/schedule-submissions/{scheduleSubmission}', [ScheduleSubmissionController::class, 'decide']);
        Route::get('/staffing-requests', [\App\Http\Controllers\StaffingRequestController::class, 'index']);
        Route::get('/staffing-requests/signatories', [\App\Http\Controllers\StaffingRequestController::class, 'signatories']);

        // =================================================
        // STUDENT VIEWING
        // =================================================

        Route::get('/users', [UserController::class, 'index']);

        Route::get('/personnel', [UserController::class, 'personnel']);
        Route::get('/department-supervisors', [UserController::class, 'departmentSupervisors']);
        Route::get('/admin/stats', [DashboardController::class, 'getStats']);
        Route::get('/admin/active-now', [AdminController::class, 'activeNow']);

        // =================================================
        // STAGE 5: Discipline & Compliance (Supervisor)
        // =================================================

        Route::get('/disciplinary/catalog', [\App\Http\Controllers\DisciplinaryController::class, 'catalog']);
        Route::get('/disciplinary/performance', [\App\Http\Controllers\DisciplinaryController::class, 'performanceIndex']);
        Route::post('/disciplinary/performance', [\App\Http\Controllers\DisciplinaryController::class, 'storePerformance']);
        Route::get('/disciplinary/awards', [\App\Http\Controllers\DisciplinaryController::class, 'awardsIndex']);
        Route::post('/disciplinary/awards', [\App\Http\Controllers\DisciplinaryController::class, 'storeAward']);
        Route::get('/disciplinary', [\App\Http\Controllers\DisciplinaryController::class, 'index']);
        Route::post('/disciplinary', [\App\Http\Controllers\DisciplinaryController::class, 'store']);
        Route::post('/disciplinary/{id}/decide', [\App\Http\Controllers\DisciplinaryController::class, 'decide']);
        Route::post('/disciplinary/{id}/resolve', [\App\Http\Controllers\DisciplinaryController::class, 'resolve']);
        Route::put('/disciplinary/{id}/resolve', [\App\Http\Controllers\DisciplinaryController::class, 'resolve']);

    });

    // =====================================================
    // GROUP ACTIVITY MANAGEMENT (Coordinator / Secretary / President)
    // Preferred Secretary/President accounts are Students with officer titles;
    // legacy WSPO Staff officer logins still work. Controllers enforce capability.
    // =====================================================
    Route::middleware(['role:Student,WSPO Staff,Super Admin'])->group(function () {
        Route::get('/financial/cleaning-groups', [\App\Http\Controllers\DailyCleaningGroupController::class, 'index']);
        Route::post('/financial/cleaning-groups', [\App\Http\Controllers\DailyCleaningGroupController::class, 'store']);
        Route::put('/financial/cleaning-groups/{group}', [\App\Http\Controllers\DailyCleaningGroupController::class, 'update']);
        Route::delete('/financial/cleaning-groups/{group}', [\App\Http\Controllers\DailyCleaningGroupController::class, 'destroy']);
        Route::get('/financial/hour-events/students', [\App\Http\Controllers\RenderedHourController::class, 'students']);
        Route::get('/financial/hour-events', [\App\Http\Controllers\RenderedHourController::class, 'index']);
        Route::post('/financial/hour-events', [\App\Http\Controllers\RenderedHourController::class, 'store']);
        Route::put('/financial/hour-events/{event}', [\App\Http\Controllers\RenderedHourController::class, 'update']);
        Route::delete('/financial/hour-events/{event}', [\App\Http\Controllers\RenderedHourController::class, 'destroy']);
        Route::post('/financial/hour-events/{event}/marks', [\App\Http\Controllers\RenderedHourController::class, 'mark']);
        Route::post('/financial/hour-events/{event}/scan', [\App\Http\Controllers\RenderedHourController::class, 'scan']);
        Route::post('/financial/hour-events/{event}/mark-absent', [\App\Http\Controllers\RenderedHourController::class, 'markRemainingAbsent']);
    });

    // =====================================================
    // WSPO STAFF + SUPER ADMIN
    // =====================================================
    Route::middleware(['role:WSPO Staff,Super Admin'])->group(function () {
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{id}', [UserController::class, 'update']);
        Route::delete('/users/{id}', [UserController::class, 'destroy']);
        Route::get('/logs', [ActivityLogController::class, 'index']);
        Route::get('/logs/people', [ActivityLogController::class, 'people']);
        Route::get('/departments', fn () => \App\Models\Department::orderBy('name')->get(['id', 'name']));
        Route::get('/offices', [OfficeController::class, 'index']);
        Route::post('/offices', [OfficeController::class, 'store']);
        Route::put('/offices/{office}', [OfficeController::class, 'update']);
        Route::get('/offices/{office}/breakdown', [OfficeController::class, 'breakdown']);

        // Only WSPO coordinates student-to-department placement.
        Route::get('/applications', [\App\Http\Controllers\ApplicationController::class, 'index']);
        Route::delete('/applications/{id}', [\App\Http\Controllers\ApplicationController::class, 'destroy']);
        Route::put('/applications/{id}/status', [\App\Http\Controllers\ApplicationController::class, 'updateStatus']);
        Route::put('/applications/{id}/schedule', [\App\Http\Controllers\ApplicationController::class, 'scheduleInterview']);
        Route::put('/applications/{id}/placement', [\App\Http\Controllers\ApplicationController::class, 'assignPlacement']);
        Route::get('/applications/{id}/match', [\App\Http\Controllers\ApplicationController::class, 'getMatchingSuggestions']);
        Route::get('/applications/{id}/forms', [\App\Http\Controllers\ApplicationController::class, 'officialForms']);
        Route::put('/students/{id}/department', [UserController::class, 'assignDepartment']);
        Route::get('/staffing-candidates', [\App\Http\Controllers\StaffingRequestController::class, 'candidates']);
        Route::patch('/staffing-requests/{staffingRequest}', [\App\Http\Controllers\StaffingRequestController::class, 'updateStatus']);

        // Stage 1: work-hour assessment records with disciplinary penalty deductions
        Route::get('/financial/records', [FinancialController::class, 'index']);
        Route::get('/financial/hours-report', [\App\Http\Controllers\RenderedHourController::class, 'report']);
        Route::post('/financial/compute-period', [FinancialController::class, 'computePeriod']);
        Route::put('/financial/records/{id}/adjustments', [FinancialController::class, 'updateAdjustments']);
        Route::delete('/financial/records/{id}', [FinancialController::class, 'destroy']);
        Route::get('/financial/export-csv', [FinancialController::class, 'exportCsv']);

        // STAGE 6: Reports & Analytics
        Route::get('/analytics/dashboard', [\App\Http\Controllers\AnalyticsController::class, 'getDashboardStats']);
        Route::get('/analytics/export-attendance', [\App\Http\Controllers\AnalyticsController::class, 'exportAttendance']);

        Route::post('/holidays', [HolidayController::class, 'store']);
        Route::put('/holidays/{holiday}', [HolidayController::class, 'update']);
        Route::delete('/holidays/{holiday}', [HolidayController::class, 'destroy']);
    });

    Route::middleware(['role:Supervisor'])->group(function () {
        Route::post('/staffing-requests', [\App\Http\Controllers\StaffingRequestController::class, 'store']);
        Route::patch('/staffing-requests/{staffingRequest}/draft', [\App\Http\Controllers\StaffingRequestController::class, 'saveDraft']);
        Route::post('/staffing-requests/{staffingRequest}/finalize', [\App\Http\Controllers\StaffingRequestController::class, 'finalize']);
        Route::post('/extra-hours', [ExtraHoursController::class, 'store']);
        Route::patch('/extra-hours/{extraHoursRequest}/draft', [ExtraHoursController::class, 'saveDraft']);
        Route::post('/extra-hours/{extraHoursRequest}/finalize', [ExtraHoursController::class, 'finalize']);
        Route::delete('/extra-hours/{extraHoursRequest}', [ExtraHoursController::class, 'destroy']);
    });

    // =====================================================
    // SUPER ADMIN ONLY
    // =====================================================

    Route::middleware(['role:Super Admin'])->group(function () {

        // =================================================
        // ADMIN DASHBOARD
        // =================================================

        Route::put('/financial/hourly-rate', [FinancialController::class, 'updateHourlyRate']);
        Route::get('/admin/dashboard-stats', [AdminController::class, 'getStats']);
        Route::get('/admin/enrolled-roster', [AdminController::class, 'enrolledRoster']);
        Route::delete('/offices/{office}', [OfficeController::class, 'destroy']);

        // Super Admin force clock-out (explicit SuperAdminAudit mutation exception).
        // Bulk closes every open regular + activity session; selected closes chosen IDs.
        Route::get('/admin/open-sessions', [\App\Http\Controllers\ForceClockOutController::class, 'openSessions']);
        Route::post('/admin/force-clock-out', [\App\Http\Controllers\ForceClockOutController::class, 'store']);

        // =================================================
        // REQUIREMENTS MANAGEMENT
        // =================================================

        Route::get('/requirements', [RequirementController::class, 'index']);

        Route::patch('/requirements/{id}/status', [RequirementController::class, 'updateStatus']);

        Route::get('/admin/bulletins', [BulletinController::class, 'index']);
        Route::post('/admin/bulletins', [BulletinController::class, 'store']);
        Route::delete('/admin/bulletins/{bulletin}', [BulletinController::class, 'destroy']);
        Route::get('/admin/bulletins/offices', [BulletinController::class, 'offices']);
        Route::get('/admin/bulletins/students', [BulletinController::class, 'students']);

    });

});
