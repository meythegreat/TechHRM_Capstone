import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/json_util.dart';
import '../../core/theme_controller.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_provider.dart';
import '../chat/messages_screen.dart';
import '../help/help_screen.dart';
import '../notifications/notification_center.dart';
import '../shared/account_screens.dart';
import '../staff/staff_admin.dart';
import '../staff/staff_operations.dart';
import '../parity/attendance_parity.dart';
import '../parity/bulletin_screens.dart';
import '../parity/evaluation_screen.dart';
import '../student/student_portal.dart';
import '../sync/student_extras.dart';

class Destination {
  const Destination(this.label, this.icon, this.page);
  final String label;
  final IconData icon;
  final Widget page;
}

List<Destination> destinationsFor(
  String? role, {
  bool mustClockAsStudent = false,
  bool canCheckActivities = false,
  bool yearLeader = false,
  bool janitorialLeader = false,
  bool janitorialImmediate = false,
}) {
  if (role == 'Student') {
    return [
      const Destination('Dashboard', Icons.dashboard_outlined, StudentOverviewScreen()),
      const Destination('Attendance / DTR', Icons.access_time, StudentAttendanceScreen()),
      if (janitorialLeader) const Destination('Janitorial code', Icons.vpn_key_outlined, JanitorialCodeScreen()),
      if (janitorialImmediate) const Destination('Janitorial approval', Icons.verified_outlined, JanitorialFinalScreen()),
      if (yearLeader) const Destination('Year Activities', Icons.groups_outlined, YearActivitiesScreen()),
      if (canCheckActivities)
        const Destination('Campus Activities', Icons.qr_code_2, AttendanceHubScreen()),
      const Destination('Hours Rendered', Icons.payments_outlined, StudentHoursScreen()),
      const Destination('My Schedule', Icons.calendar_month_outlined, StudentScheduleScreen()),
      const Destination('Requirements', Icons.description_outlined, StudentRequirementsScreen()),
      const Destination('Disciplinary Records', Icons.gavel_outlined, StudentDisciplinaryScreen()),
      const Destination('Application Status', Icons.assignment_outlined, StudentApplicationScreen()),
      const Destination('Messages', Icons.chat_bubble_outline, MessagesScreen()),
      const Destination('Help', Icons.help_outline, HelpScreen()),
      const Destination('Settings', Icons.settings_outlined, ProfileSettingsScreen()),
    ];
  }

  final admin = role == 'WSPO Staff' || role == 'Super Admin';
  return [
    const Destination('Dashboard', Icons.dashboard_outlined, StaffDashboardScreen()),
    if (role == 'Super Admin') const Destination('Bulletins', Icons.campaign_outlined, BulletinManagementScreen()),
    if (mustClockAsStudent)
      const Destination('My Attendance / DTR', Icons.access_time, StudentAttendanceScreen()),
    if (!mustClockAsStudent) const Destination('Timesheets', Icons.fact_check_outlined, TimesheetsScreen()),
    if (!mustClockAsStudent) const Destination('Schedules', Icons.calendar_month_outlined, SchedulesScreen()),
    if (role == 'Super Admin') const Destination('Document Review', Icons.folder_open_outlined, DocumentReviewScreen()),
    if (admin && !mustClockAsStudent) const Destination('Applications', Icons.how_to_reg_outlined, ApplicationsScreen()),
    const Destination('Attendance Hub', Icons.qr_code_2, AttendanceHubScreen()),
    if (!mustClockAsStudent) const Destination('Compliance', Icons.gavel_outlined, ComplianceScreen()),
    if (!mustClockAsStudent && role != 'Immediate Supervisor')
      const Destination('Evaluation', Icons.fact_check_outlined, EvaluationScreen()),
    if (admin && !mustClockAsStudent) ...[
      const Destination('Audit Trail', Icons.history, AuditLogsScreen()),
      const Destination('User Management', Icons.group_outlined, UsersScreen()),
      const Destination('Offices', Icons.apartment_outlined, OfficesScreen()),
      const Destination('Reports & Analytics', Icons.insights_outlined, AnalyticsScreen()),
      const Destination('Hours Rendered', Icons.payments_outlined, FinancialScreen()),
    ],
    if (admin && mustClockAsStudent)
      const Destination('Hours Rendered', Icons.payments_outlined, FinancialScreen()),
    const Destination('Messages', Icons.chat_bubble_outline, MessagesScreen()),
    const Destination('Help', Icons.help_outline, HelpScreen()),
    const Destination('Profile Settings', Icons.settings_outlined, ProfileSettingsScreen()),
  ];
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  NotificationCenter? _notes;
  Timer? _presence;
  bool _flagsLoaded = false;
  bool _yearLeader = false;
  bool _janitorialLeader = false;
  bool _janitorialImmediate = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final api = context.read<AuthProvider>().api;
    _notes ??= NotificationCenter(api)..start();
    if (_presence == null) {
      api.post('/chat/presence', {}).then((_) {}, onError: (_) {});
      _presence = Timer.periodic(const Duration(seconds: 25), (_) {
        api.post('/chat/presence', {}).then((_) {}, onError: (_) {});
      });
    }
    if (context.read<AuthProvider>().userRole == 'Student' && !_flagsLoaded) {
      _flagsLoaded = true;
      _loadStudentFlags();
    }
  }

  Future<void> _loadStudentFlags() async {
    final auth = context.read<AuthProvider>();
    var yearLeader = false;
    var janitorialLeader = false;
    var janitorialImmediate = false;
    try {
      final year = asMap(await auth.api.get('/attendance/my-year-activities'));
      yearLeader = year['leader'] == true;
    } catch (_) {}
    try {
      final groups = asMaps(asMap(await auth.api.get('/attendance/janitorial-groups'))['groups']);
      janitorialLeader = groups.any((group) => numOf(asMap(group['supervisor'])['id']).toInt() == auth.userId);
      janitorialImmediate = groups.any((group) => numOf(asMap(group['immediate_supervisor'])['id']).toInt() == auth.userId);
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _yearLeader = yearLeader;
      _janitorialLeader = janitorialLeader;
      _janitorialImmediate = janitorialImmediate;
    });
  }

  @override
  void dispose() {
    _presence?.cancel();
    _notes?.dispose();
    super.dispose();
  }

  void _openNotice(AppNotification item) {
    final notes = _notes;
    if (notes == null) return;
    notes.markRead(item);
    notes.close();
    final role = context.read<AuthProvider>().userRole;
    final title = item.title;
    final normalized = title.toLowerCase();
    String? label;
    if (normalized.contains('clock in') || normalized.contains('clock out') || normalized.contains('overtime')) {
      label = role == 'Student' ? 'Attendance / DTR' : 'Timesheets';
    } else if (role == 'Supervisor' && title.contains('Working Student Assigned')) {
      label = 'Dashboard';
    } else if (title.contains('Schedule') || title.contains('Working Student') || title.contains('Office Assignment')) {
      label = role == 'Student' ? 'My Schedule' : 'Schedules';
    } else if (title.contains('Timesheet') || title.contains('Signed In') || title.contains('Signed Out')) {
      label = role == 'Student' ? 'Attendance / DTR' : 'Timesheets';
    } else if (title.contains('Requirement')) {
      label = role == 'Super Admin' ? 'Document Review' : 'Requirements';
    } else if (title.contains('Signup') || title.contains('Application')) {
      label = role == 'Student' ? 'Application Status' : 'Applications';
    } else if (title.contains('Account')) {
      label = 'User Management';
    } else if (title.contains('Appeal') || title.contains('Disciplinary')) {
      label = role == 'Student' ? 'Disciplinary Records' : 'Compliance';
    } else if (title.contains('Message')) {
      label = 'Messages';
    } else if (title.contains('Evaluation')) {
      label = 'Evaluation';
    } else if (title.contains('Bulletin') || title.contains('Announcement')) {
      label = role == 'Super Admin' ? 'Bulletins' : 'Dashboard';
    } else if (title.contains('Hour') || title.contains('Extra')) {
      label = role == 'Student' ? 'Hours Rendered' : 'Timesheets';
    }
    if (label == null) return;
    final auth = context.read<AuthProvider>();
    final next = destinationsFor(
      role,
      mustClockAsStudent: auth.mustClockAsStudent,
      canCheckActivities: auth.canCheckActivityAttendance,
      yearLeader: _yearLeader,
      janitorialLeader: _janitorialLeader,
      janitorialImmediate: _janitorialImmediate,
    ).indexWhere((destination) => destination.label == label);
    if (next >= 0) setState(() => _index = next);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final theme = context.watch<ThemeController>();
    final notes = _notes!;
    final scheme = Theme.of(context).colorScheme;
    final items = destinationsFor(
      auth.userRole,
      mustClockAsStudent: auth.mustClockAsStudent,
      canCheckActivities: auth.canCheckActivityAttendance,
      yearLeader: _yearLeader,
      janitorialLeader: _janitorialLeader,
      janitorialImmediate: _janitorialImmediate,
    );
    final index = _index >= items.length ? 0 : _index;
    final current = items[index];

    return AnimatedBuilder(
      animation: notes,
      builder: (context, _) {
        return Scaffold(
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          appBar: AppBar(
            title: Text(current.label),
            bottom: const PreferredSize(preferredSize: Size.fromHeight(1), child: Divider(height: 1)),
            actions: [
              IconButton(
                tooltip: theme.isDark ? 'Light mode' : 'Dark mode',
                onPressed: theme.toggle,
                icon: Icon(theme.isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
              ),
              IconButton(
                tooltip: 'Notifications',
                onPressed: notes.toggle,
                icon: Badge(
                  isLabelVisible: notes.unread > 0,
                  label: Text('${notes.unread}'),
                  child: const Icon(Icons.notifications_none_rounded),
                ),
              ),
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: IconButton(
                  tooltip: 'Sign out',
                  onPressed: () async {
                    if (!await confirm(context, 'Sign out of WoSPIS?')) return;
                    if (context.mounted) await context.read<AuthProvider>().logout();
                  },
                  icon: const Icon(Icons.logout_rounded),
                ),
              ),
            ],
          ),
          drawer: Drawer(
            shape: const RoundedRectangleBorder(),
            child: SafeArea(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    margin: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(colors: [Color(0xFF1E3A8A), Color(0xFF2563EB)]),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('WoSPIS', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -0.4)),
                        const SizedBox(height: 10),
                        Text(auth.userName ?? '', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 2),
                        Text('${auth.userRole ?? ''} · ${auth.userDepartment ?? ''}', style: const TextStyle(color: Color(0xFFDBEAFE), fontSize: 12, fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                  ListTile(
                    leading: Icon(theme.isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined, color: scheme.onSurfaceVariant),
                    title: Text(theme.isDark ? 'Light mode' : 'Dark mode', style: TextStyle(fontWeight: FontWeight.w700, color: scheme.onSurface)),
                    subtitle: const Text('Follows sunrise and sunset in Roxas City'),
                    onTap: theme.toggle,
                  ),
                  Expanded(
                    child: ListView(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      children: [
                        for (var i = 0; i < items.length; i++)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: ListTile(
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              selected: i == index,
                              selectedTileColor: scheme.primary.withValues(alpha: 0.12),
                              leading: Icon(items[i].icon, color: i == index ? scheme.primary : scheme.onSurfaceVariant),
                              title: Text(items[i].label, style: TextStyle(fontWeight: i == index ? FontWeight.w800 : FontWeight.w600, color: i == index ? scheme.primary : scheme.onSurface)),
                              onTap: () {
                                setState(() => _index = i);
                                Navigator.pop(context);
                              },
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          body: Stack(
            children: [
              current.page,
              if (notes.open)
                Positioned.fill(
                  child: GestureDetector(onTap: notes.close, behavior: HitTestBehavior.opaque, child: const SizedBox.expand()),
                ),
              if (notes.live != null)
                Positioned(
                  top: 12,
                  right: 12,
                  child: LiveNotice(
                    item: notes.live!,
                    onDismiss: notes.hideLive,
                    onRead: () => notes.markRead(notes.live!),
                    onDelete: () => notes.dismiss(notes.live!.id),
                  ),
                ),
              Positioned(
                left: 12,
                bottom: 12,
                child: SizedBox(
                  width: MediaQuery.sizeOf(context).width > 344 ? 320 : MediaQuery.sizeOf(context).width - 24,
                  child: const BulletinPopup(),
                ),
              ),
              if (notes.open)
                Positioned(
                  top: 8,
                  right: 12,
                  child: NotificationPanel(center: notes, onOpen: _openNotice),
                ),
            ],
          ),
        );
      },
    );
  }
}
