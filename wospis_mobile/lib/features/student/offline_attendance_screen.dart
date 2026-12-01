import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/json_util.dart';
import '../../core/offline/offline_attendance_outbox.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_provider.dart';
import '../sync/media_tools.dart';

const _draftKey = 'wospis_offline_attendance_draft';
const _groupsKey = 'wospis_janitorial_groups_cache';
const _draftId = 'attendance-draft';

class OfflineAttendanceScreen extends StatefulWidget {
  const OfflineAttendanceScreen({super.key});

  @override
  State<OfflineAttendanceScreen> createState() => _OfflineAttendanceScreenState();
}

class _ShiftDraft {
  _ShiftDraft()
      : date = TextEditingController(text: DateTime.now().toIso8601String().split('T').first),
        timeIn = TextEditingController(text: '08:00'),
        timeOut = TextEditingController(text: '12:00');

  final TextEditingController date;
  final TextEditingController timeIn;
  final TextEditingController timeOut;
  String? beforePath;
  String? afterPath;
  String? beforeCapturedAt;
  String? afterCapturedAt;

  void dispose() {
    date.dispose();
    timeIn.dispose();
    timeOut.dispose();
  }
}

class _OfflineAttendanceScreenState extends State<OfflineAttendanceScreen> {
  final _outbox = OfflineAttendanceOutbox();
  final _reason = TextEditingController(text: 'Office had no internet; submitted for supervisor approval.');
  final _shifts = <_ShiftDraft>[_ShiftDraft()];
  String _type = 'regular';
  List<Map<String, dynamic>> _groups = [];
  int? _groupId;
  bool _saving = false;
  bool _ready = false;
  bool _keepDraft = true;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  @override
  void dispose() {
    final draft = {
      'request_type': _type,
      'reason': _reason.text,
      'group_id': _groupId,
      'shifts': [
        for (final shift in _shifts)
          {
            'date': shift.date.text,
            'time_in': shift.timeIn.text,
            'time_out': shift.timeOut.text,
            'before_photo_path': shift.beforePath,
            'after_photo_path': shift.afterPath,
            'before_captured_at': shift.beforeCapturedAt,
            'after_captured_at': shift.afterCapturedAt,
          },
      ],
    };
    _reason.dispose();
    for (final shift in _shifts) {
      shift.dispose();
    }
    if (_keepDraft) {
      SharedPreferences.getInstance().then((prefs) => prefs.setString(_draftKey, jsonEncode(draft)));
    }
    super.dispose();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    final cached = prefs.getString(_groupsKey);
    if (cached != null) {
      try {
        _groups = asMaps(jsonDecode(cached));
      } catch (_) {}
    }
    final raw = prefs.getString(_draftKey);
    if (raw != null) {
      try {
        final draft = asMap(jsonDecode(raw));
        _type = textOf(draft['request_type'], 'regular');
        _reason.text = textOf(draft['reason'], _reason.text);
        _groupId = draft['group_id'] == null ? null : numOf(draft['group_id']).toInt();
        final saved = asMaps(draft['shifts']);
        if (saved.isNotEmpty) {
          for (final shift in _shifts) {
            shift.dispose();
          }
          _shifts
            ..clear()
            ..addAll(saved.map((row) {
              final shift = _ShiftDraft();
              shift.date.text = textOf(row['date'], shift.date.text);
              shift.timeIn.text = textOf(row['time_in'], shift.timeIn.text);
              shift.timeOut.text = textOf(row['time_out'], shift.timeOut.text);
              shift.beforePath = textOf(row['before_photo_path'], '');
              shift.afterPath = textOf(row['after_photo_path'], '');
              shift.beforeCapturedAt = textOf(row['before_captured_at'], '');
              shift.afterCapturedAt = textOf(row['after_captured_at'], '');
              if (shift.beforePath!.isEmpty) shift.beforePath = null;
              if (shift.afterPath!.isEmpty) shift.afterPath = null;
              if (shift.beforeCapturedAt!.isEmpty) shift.beforeCapturedAt = null;
              if (shift.afterCapturedAt!.isEmpty) shift.afterCapturedAt = null;
              return shift;
            }));
        }
      } catch (_) {}
    }
    if (mounted) setState(() => _ready = true);
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/attendance/janitorial-groups'));
      final groups = asMaps(data['groups']);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_groupsKey, jsonEncode(groups));
      if (!mounted) return;
      setState(() {
        _groups = groups;
        _groupId ??= groups.isEmpty ? null : numOf(groups.first['id']).toInt();
      });
    } catch (_) {}
  }

  Future<void> _persist() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_draftKey, jsonEncode({
      'request_type': _type,
      'reason': _reason.text,
      'group_id': _groupId,
      'shifts': [
        for (final shift in _shifts)
          {
            'date': shift.date.text,
            'time_in': shift.timeIn.text,
            'time_out': shift.timeOut.text,
            'before_photo_path': shift.beforePath,
            'after_photo_path': shift.afterPath,
            'before_captured_at': shift.beforeCapturedAt,
            'after_captured_at': shift.afterCapturedAt,
          },
      ],
    }));
  }

  Future<void> _clearDraft() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_draftKey);
    await deleteStoredPhotos({'client_request_id': _draftId});
  }

  List<Map<String, dynamic>> get _mine {
    final userId = context.read<AuthProvider>().userId;
    return _groups.where((group) {
      final leader = numOf(asMap(group['supervisor'])['id']).toInt() == userId;
      final member = asMaps(group['members']).any((row) => numOf(row['id']).toInt() == userId);
      return leader || member;
    }).toList();
  }

  Future<void> _capture(_ShiftDraft shift, String phase) async {
    final shot = await captureStampedPhoto();
    if (shot == null || !mounted) return;
    final index = _shifts.indexOf(shift);
    final path = await saveOfflinePhoto(_draftId, index < 0 ? 0 : index, phase, shot.bytes);
    setState(() {
      if (phase == 'before') {
        shift.beforePath = path;
        shift.beforeCapturedAt = shot.capturedAt.toUtc().toIso8601String();
      } else {
        shift.afterPath = path;
        shift.afterCapturedAt = shot.capturedAt.toUtc().toIso8601String();
      }
    });
    await _persist();
  }

  Future<void> _submit() async {
    if (_shifts.isEmpty) return;
    final mine = _mine;
    if (_type == 'janitorial' && mine.isEmpty) {
      toast(context, 'You need a janitorial group assignment before submitting this request.', error: true);
      return;
    }
    if (_type == 'janitorial' && _groupId == null) {
      toast(context, 'Choose which janitorial group this offline duty was for.', error: true);
      return;
    }
    if (_type == 'janitorial' && _shifts.any((shift) => shift.beforePath == null || shift.afterPath == null || shift.beforeCapturedAt == null || shift.afterCapturedAt == null)) {
      toast(context, 'Enter your time in, and capture the before and after photos with the live camera.', error: true);
      return;
    }
    setState(() => _saving = true);
    final requestId = _outbox.newClientRequestId();
    final shifts = <Map<String, dynamic>>[];
    for (var index = 0; index < _shifts.length; index++) {
      final shift = _shifts[index];
      final timeIn = shift.timeIn.text.trim();
      final timeOut = _type == 'janitorial' ? plusFourHours(timeIn) : shift.timeOut.text.trim();
      String? beforePath;
      String? afterPath;
      if (_type == 'janitorial') {
        beforePath = await saveOfflinePhoto(requestId, index, 'before', await File(shift.beforePath!).readAsBytes());
        afterPath = await saveOfflinePhoto(requestId, index, 'after', await File(shift.afterPath!).readAsBytes());
      }
      shifts.add({
        'date': shift.date.text.trim(),
        'time_in': timeIn,
        'time_out': timeOut,
        if (_type == 'janitorial') 'janitorial_group_id': _groupId,
        if (beforePath != null) 'before_photo_path': beforePath,
        if (afterPath != null) 'after_photo_path': afterPath,
        if (shift.beforeCapturedAt != null) 'before_captured_at': shift.beforeCapturedAt,
        if (shift.afterCapturedAt != null) 'after_captured_at': shift.afterCapturedAt,
        if (_type == 'janitorial') 'capture_source': 'live_camera',
      });
    }
    final payload = {
      'client_request_id': requestId,
      'request_type': _type,
      'reason': _reason.text.trim(),
      'shifts': shifts,
    };
    final api = context.read<AuthProvider>().api;
    try {
      if (_type == 'janitorial') {
        await _uploadNow(api, payload);
      } else {
        await api.post('/attendance/manual-requests', {
          'client_request_id': requestId,
          'request_type': _type,
          'reason': _reason.text.trim(),
          'shifts': [
            for (final shift in shifts)
              {
                'date': shift['date'],
                'time_in': shift['time_in'],
                'time_out': shift['time_out'],
              },
          ],
        });
      }
      await deleteStoredPhotos(payload);
      _keepDraft = false;
      await _clearDraft();
      if (!mounted) return;
      toast(context, 'Request submitted for supervisor approval.');
      Navigator.pop(context, true);
    } catch (error) {
      if (shouldQueueOfflineAttendance(error)) {
        await _outbox.enqueue(payload);
        _keepDraft = false;
        await _clearDraft();
        if (!mounted) return;
        toast(context, 'Saved on this device — will upload when online.');
        Navigator.pop(context, true);
        return;
      }
      await deleteStoredPhotos(payload);
      if (mounted) toast(context, errorText(error), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _uploadNow(dynamic api, Map<String, dynamic> item) async {
    final shifts = asMaps(item['shifts']);
    final fields = <String, String>{
      'request_type': 'janitorial',
      'client_request_id': textOf(item['client_request_id']),
      if (textOf(item['reason']).isNotEmpty) 'reason': textOf(item['reason']),
    };
    final files = <http.MultipartFile>[];
    for (var index = 0; index < shifts.length; index++) {
      final shift = shifts[index];
      fields['shifts[$index][date]'] = textOf(shift['date']);
      fields['shifts[$index][time_in]'] = textOf(shift['time_in']);
      fields['shifts[$index][time_out]'] = textOf(shift['time_out']);
      fields['shifts[$index][janitorial_group_id]'] = textOf(shift['janitorial_group_id']);
      fields['shifts[$index][before_captured_at]'] = textOf(shift['before_captured_at']);
      fields['shifts[$index][after_captured_at]'] = textOf(shift['after_captured_at']);
      fields['shifts[$index][capture_source]'] = 'live_camera';
      files.add(await http.MultipartFile.fromPath('shifts[$index][before_photo]', textOf(shift['before_photo_path']), filename: 'before.jpg', contentType: MediaType('image', 'jpeg')));
      files.add(await http.MultipartFile.fromPath('shifts[$index][after_photo]', textOf(shift['after_photo_path']), filename: 'after.jpg', contentType: MediaType('image', 'jpeg')));
    }
    await api.upload('/attendance/manual-requests', fields: fields, files: files);
  }

  @override
  Widget build(BuildContext context) {
    final mine = _mine;
    return Scaffold(
      appBar: AppBar(title: const Text('Offline attendance')),
      body: !_ready
          ? const Center(child: CircularProgressIndicator())
          : PageBody(
        children: [
          const Text('Regular offline is for an office with no internet. Janitorial offline needs live before and after camera photos and credits 4 hours from time in after approval. Class-hours covers duty during a scheduled class. If you are offline, the request and photos stay on this device and upload when you reconnect.'),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _type,
            decoration: const InputDecoration(labelText: 'Request type'),
            items: const [
              DropdownMenuItem(value: 'regular', child: Text('Regular offline attendance')),
              DropdownMenuItem(value: 'janitorial', child: Text('Janitorial offline attendance')),
              DropdownMenuItem(value: 'class_hours', child: Text('Class-hours duty')),
            ],
            onChanged: (value) {
              if (value == null) return;
              setState(() {
                _type = value;
                if (value == 'janitorial') {
                  _reason.text = 'Janitorial offline duty; office had no internet.';
                  _groupId ??= mine.isEmpty ? null : numOf(mine.first['id']).toInt();
                } else if (value == 'class_hours') {
                  _reason.text = 'Duty during class hours; submitted for supervisor approval.';
                } else {
                  _reason.text = 'Office had no internet; submitted for supervisor approval.';
                }
              });
            },
          ),
          if (_type == 'janitorial' && mine.isEmpty)
            const EmptyNote('You need a janitorial group assignment before submitting this request.'),
          if (_type == 'janitorial' && mine.isNotEmpty)
            DropdownButtonFormField<int>(
              key: ValueKey(mine.map((group) => group['id']).join('-')),
              initialValue: mine.any((group) => numOf(group['id']).toInt() == _groupId) ? _groupId : numOf(mine.first['id']).toInt(),
              decoration: const InputDecoration(labelText: 'Janitorial group'),
              items: [
                for (final group in mine)
                  DropdownMenuItem(value: numOf(group['id']).toInt(), child: Text(textOf(group['area'], textOf(group['name'])))),
              ],
              onChanged: (value) => setState(() => _groupId = value),
            ),
          for (var index = 0; index < _shifts.length; index++) ...[
            const SizedBox(height: 8),
            Text('Shift ${index + 1}', style: const TextStyle(fontWeight: FontWeight.w800)),
            TextField(controller: _shifts[index].date, decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)')),
            ClockField(controller: _shifts[index].timeIn, label: 'Time in'),
            if (_type == 'janitorial')
              ListenableBuilder(
                listenable: _shifts[index].timeIn,
                builder: (context, _) => InputDecorator(
                  decoration: const InputDecoration(labelText: 'Recorded time out'),
                  child: Text(whenOf(plusFourHours(_shifts[index].timeIn.text))),
                ),
              )
            else
              ClockField(controller: _shifts[index].timeOut, label: 'Time out'),
            if (_type == 'janitorial') ...[
              const Text('Live camera only. Gallery uploads are not accepted. The date and time are stamped on each photo.'),
              Wrap(spacing: 8, children: [
                OutlinedButton.icon(
                  onPressed: () => _capture(_shifts[index], 'before'),
                  icon: const Icon(Icons.photo_camera_outlined),
                  label: Text(_shifts[index].beforePath == null ? 'Before photo' : 'Retake before'),
                ),
                OutlinedButton.icon(
                  onPressed: () => _capture(_shifts[index], 'after'),
                  icon: const Icon(Icons.photo_camera_outlined),
                  label: Text(_shifts[index].afterPath == null ? 'After photo' : 'Retake after'),
                ),
              ]),
            ],
            if (_shifts.length > 1)
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => setState(() => _shifts.removeAt(index).dispose()),
                  child: const Text('Remove shift'),
                ),
              ),
          ],
          if (_shifts.length < 10)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => setState(() => _shifts.add(_ShiftDraft())),
                child: const Text('Add shift'),
              ),
            ),
          TextField(controller: _reason, decoration: const InputDecoration(labelText: 'Reason'), maxLines: 2),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _saving ? null : _submit,
            child: Text(_saving ? 'Saving…' : 'Submit'),
          ),
        ],
      ),
    );
  }
}
