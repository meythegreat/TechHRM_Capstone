import 'dart:async';

import 'package:flutter/material.dart';
import '../../core/api/api_client.dart';
import '../../core/offline/offline_attendance_outbox.dart';

class AuthProvider with ChangeNotifier {
  final ApiClient _api = ApiClient();
  final _storage = kSecureStorage;

  bool _ready = false;
  bool _isLoading = false;
  String? _userRole;
  String? _userName;
  String? _userDepartment;
  String? _phone;
  int? _userId;
  bool _mustChangePassword = false;
  bool _canCheckActivityAttendance = false;
  bool _canIssueDailyAttendance = false;
  bool _canManageActivityGroups = false;
  bool _canManageJanitorialGroups = false;
  bool _mustClockAsStudent = false;
  bool _supervisorAbsent = false;
  bool _secretaryActing = false;
  String? _officerPosition;
  Timer? _sessionFlushTimer;
  final _outbox = OfflineAttendanceOutbox();

  bool get ready => _ready;
  bool get isLoading => _isLoading;
  String? get userRole => _userRole;
  String? get userName => _userName;
  String? get userDepartment => _userDepartment;
  String? get phone => _phone;
  int? get userId => _userId;
  bool get mustChangePassword => _mustChangePassword;
  bool get canCheckActivityAttendance => _canCheckActivityAttendance;
  bool get canIssueDailyAttendance => _canIssueDailyAttendance;
  bool get canManageActivityGroups => _canManageActivityGroups;
  bool get canManageJanitorialGroups => _canManageJanitorialGroups;
  bool get mustClockAsStudent => _mustClockAsStudent;
  bool get supervisorAbsent => _supervisorAbsent;
  bool get secretaryActing => _secretaryActing;
  String? get officerPosition => _officerPosition;
  bool get isAuthenticated => _userRole != null;
  ApiClient get api => _api;

  AuthProvider() {
    restore();
  }

  Future<void> restore() async {
    try {
      final token = await _storage.read(key: 'auth_token').timeout(const Duration(seconds: 2));
      if (token == null || token.isEmpty) return;
      final data = await _api.get('/user');
      if (data is Map) {
        _applyUser(Map<String, dynamic>.from(data));
        _armSessionFlush();
      }
    } catch (_) {
      await _storage.delete(key: 'auth_token');
      _clear();
    } finally {
      _ready = true;
      notifyListeners();
    }
  }

  Future<String?> login(String username, String password) async {
    _isLoading = true;
    notifyListeners();
    try {
      final data = await _api.post('/mobile/login', {
        'username': username,
        'password': password,
      });
      if (data is! Map || data['token'] == null || data['user'] is! Map) {
        return 'Unexpected login response.';
      }
      await _storage.write(key: 'auth_token', value: data['token'].toString());
      _applyUser(Map<String, dynamic>.from(data['user'] as Map));
      _armSessionFlush();
      unawaited(_flushQueuedAttendance(rearm: false));
      return null;
    } on ApiException catch (error) {
      return error.message;
    } catch (error) {
      debugPrint('Login failed: $error');
      final detail = error.toString();
      if (detail.contains('SocketException') || detail.contains('Connection refused') || detail.contains('Failed host lookup')) {
        return 'Cannot connect to server. Start the API with php artisan serve, then try again.';
      }
      return 'Sign-in could not be saved on this Mac. Quit the app completely and open it again.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<String?> forgotPassword(String username) async {
    try {
      final data = await _api.post('/forgot-password', {'username': username});
      if (data is Map && data['message'] != null) return data['message'].toString();
      return 'If that account exists, a temporary password was sent.';
    } on ApiException catch (error) {
      return error.message;
    } catch (_) {
      return 'Cannot connect to server. Check your connection.';
    }
  }

  Future<void> refreshProfile() async {
    final data = await _api.get('/user');
    if (data is Map) {
      _applyUser(Map<String, dynamic>.from(data));
      notifyListeners();
    }
  }

  void markPasswordChanged() {
    _mustChangePassword = false;
    notifyListeners();
  }

  Future<void> logout() async {
    _sessionFlushTimer?.cancel();
    _sessionFlushTimer = null;
    try {
      await _outbox.flush(_api).timeout(const Duration(seconds: 8));
    } catch (_) {}
    try {
      await _api.delete('/chat/presence');
    } catch (_) {}
    try {
      await _api.post('/logout', {});
    } catch (_) {}
    await _storage.delete(key: 'auth_token');
    _clear();
    notifyListeners();
  }

  void _applyUser(Map<String, dynamic> user) {
    _userRole = user['role']?.toString();
    _userName = user['name']?.toString();
    _phone = user['phone_number']?.toString();
    _userId = user['id'] is int ? user['id'] as int : int.tryParse('${user['id']}');
    _mustChangePassword = user['must_change_password'] == true;
    final profile = user['profile'];
    String office = '';
    if (profile is Map) {
      office = profile['assigned_office']?.toString() ?? '';
      _userDepartment = office.isEmpty ? 'No Department Assigned' : office;
    } else if (_userRole == 'Super Admin') {
      _userDepartment = 'Management';
    } else {
      _userDepartment = 'No Department Assigned';
    }
    if (user['assigned_office'] != null && user['assigned_office'].toString().trim().isNotEmpty) {
      office = user['assigned_office'].toString().trim();
      _userDepartment = office;
    }
    final officer = (user['officer_position'] ?? (profile is Map ? profile['officer_position'] : null))?.toString() ?? '';
    _officerPosition = officer.trim().isEmpty ? null : officer.trim();
    final flagged = user['can_check_activity_attendance'] == true || user['can_issue_activity_attendance'] == true;
    _canCheckActivityAttendance = flagged || _looksLikeActivityChecker(_userRole, office, _officerPosition);
    _canManageActivityGroups = user['can_manage_activity_groups'] == true;
    _canManageJanitorialGroups = user['can_manage_janitorial_groups'] == true;
    _supervisorAbsent = user['supervisor_absent'] == true;
    _secretaryActing = user['acting'] == true;
    _canIssueDailyAttendance = user['can_issue_daily_attendance'] == true
        || (_userRole == 'Supervisor')
        || (_userRole == 'Department Secretary' && _secretaryActing)
        || (_userRole == 'WSPO Staff' && !_mustClockAsStudentFlag(user) && _looksLikeCoordinator(office));
    _mustClockAsStudent = user['must_clock_as_student'] == true
        || user['is_student_officer'] == true
        || _userRole == 'Student'
        || _mustClockAsStudentFlag(user);
  }

  bool _mustClockAsStudentFlag(Map<String, dynamic> user) {
    if (user['is_student_officer'] == true) return true;
    final office = (user['assigned_office'] ?? '').toString().trim().toLowerCase();
    return office == 'wspo secretary'
        || office == 'wspo president'
        || office.contains('wspo secretary')
        || office.contains('wspo president');
  }

  bool _looksLikeCoordinator(String office) {
    final normalized = office.trim().toLowerCase();
    return normalized.isEmpty || normalized == 'wspo' || normalized == 'unassigned' || normalized == 'wspo coordinator';
  }

  bool _looksLikeActivityChecker(String? role, String office, String? officer) {
    final officerNorm = (officer ?? '').trim().toLowerCase();
    if (role == 'Student') {
      return officerNorm == 'wspo secretary' || officerNorm.contains('wspo secretary');
    }
    if (role != 'WSPO Staff') return false;
    final normalized = office.trim().toLowerCase();
    if (officerNorm == 'wspo secretary' || officerNorm.contains('wspo secretary')) {
      return true;
    }
    if (normalized.isEmpty || normalized == 'wspo' || normalized == 'unassigned') return true;
    return normalized == 'wspo secretary'
        || normalized == 'wspo coordinator'
        || normalized.contains('wspo secretary')
        || normalized.contains('wspo coordinator');
  }

  /// Login tokens stop working at 11:59:59 PM Asia/Manila. Upload queued
  /// attendance at 11:58 PM, while this session can still be accepted.
  void _armSessionFlush() {
    _sessionFlushTimer?.cancel();
    if (_userRole == null) return;
    final delay = _delayUntilManilaAttendanceFlush();
    if (delay == Duration.zero) {
      unawaited(_flushQueuedAttendance(rearm: true));
      return;
    }
    _sessionFlushTimer = Timer(delay, () => unawaited(_flushQueuedAttendance(rearm: true)));
  }

  Future<void> _flushQueuedAttendance({required bool rearm}) async {
    try {
      await _outbox.flush(_api).timeout(const Duration(seconds: 20));
    } catch (_) {}
    if (!rearm || _userRole == null) return;
    _sessionFlushTimer?.cancel();
    _sessionFlushTimer = Timer(const Duration(seconds: 90), _armSessionFlush);
  }

  Duration _delayUntilManilaAttendanceFlush([DateTime? clock]) {
    final manila = (clock ?? DateTime.now()).toUtc().add(const Duration(hours: 8));
    const flushAt = Duration(hours: 23, minutes: 58);
    final seconds = Duration(hours: manila.hour, minutes: manila.minute, seconds: manila.second);
    if (seconds < flushAt) return flushAt - seconds;
    final expiry = const Duration(hours: 23, minutes: 59, seconds: 59);
    if (seconds <= expiry) return Duration.zero;
    return const Duration(hours: 24) - seconds + flushAt;
  }

  void _clear() {
    _userRole = null;
    _userName = null;
    _userDepartment = null;
    _phone = null;
    _userId = null;
    _mustChangePassword = false;
    _canCheckActivityAttendance = false;
    _canIssueDailyAttendance = false;
    _canManageActivityGroups = false;
    _canManageJanitorialGroups = false;
    _mustClockAsStudent = false;
    _supervisorAbsent = false;
    _secretaryActing = false;
    _officerPosition = null;
  }
}
