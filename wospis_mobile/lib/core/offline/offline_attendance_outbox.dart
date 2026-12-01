import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../api/api_client.dart';
import '../json_util.dart';

const _prefsKey = 'wospis_offline_attendance_outbox';

bool shouldQueueOfflineAttendance(Object error) {
  if (error is ApiException) {
    final code = error.statusCode;
    if (code == null) return true;
    // Retry transport / server failures; keep validation errors for the user.
    return code >= 500 || code == 0;
  }
  return true;
}

class OfflineAttendanceOutbox {
  OfflineAttendanceOutbox({SharedPreferences? prefs}) : _prefsOverride = prefs;

  final SharedPreferences? _prefsOverride;
  static const _uuid = Uuid();

  Future<SharedPreferences> _prefs() async =>
      _prefsOverride ?? await SharedPreferences.getInstance();

  String newClientRequestId() => _uuid.v4();

  Future<List<Map<String, dynamic>>> list() async {
    final raw = (await _prefs()).getString(_prefsKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! List) return [];
      return [
        for (final row in decoded)
          if (row is Map) Map<String, dynamic>.from(row),
      ];
    } catch (_) {
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> enqueue(Map<String, dynamic> item) async {
    final rows = await list();
    final id = textOf(item['client_request_id']);
    final next = [
      ...rows.where((row) => textOf(row['client_request_id']) != id),
      {
        ...item,
        'queued_at': item['queued_at'] ?? DateTime.now().toIso8601String(),
        'last_error': item['last_error'],
      },
    ];
    await _save(next);
    return next;
  }

  Future<List<Map<String, dynamic>>> remove(String clientRequestId) async {
    final rows = await list();
    for (final row in rows) {
      if (textOf(row['client_request_id']) == clientRequestId) {
        await deleteStoredPhotos(row);
      }
    }
    final next = [
      for (final row in rows)
        if (textOf(row['client_request_id']) != clientRequestId) row,
    ];
    await _save(next);
    return next;
  }

  Future<List<Map<String, dynamic>>> updateError(
    String clientRequestId,
    String? lastError,
  ) async {
    final next = [
      for (final row in await list())
        if (textOf(row['client_request_id']) == clientRequestId)
          {...row, 'last_error': lastError}
        else
          row,
    ];
    await _save(next);
    return next;
  }

  /// Upload queued requests. Returns uploaded count and remaining rows.
  Future<({int uploaded, List<Map<String, dynamic>> remaining, List<String> errors})>
      flush(ApiClient api) async {
    final rows = await list();
    if (rows.isEmpty) {
      return (uploaded: 0, remaining: const <Map<String, dynamic>>[], errors: const <String>[]);
    }

    var uploaded = 0;
    final errors = <String>[];
    var remaining = List<Map<String, dynamic>>.from(rows);

    for (final item in rows) {
      final id = textOf(item['client_request_id']);
      try {
        await _submit(api, item);
        remaining = await remove(id);
        uploaded += 1;
      } catch (error) {
        if (shouldQueueOfflineAttendance(error)) {
          errors.add('Still offline — will retry when connected.');
          break;
        }
        final message = error is ApiException ? error.message : error.toString();
        remaining = await updateError(id, message);
        errors.add(message);
      }
    }

    return (uploaded: uploaded, remaining: remaining, errors: errors);
  }

  Future<void> _submit(ApiClient api, Map<String, dynamic> item) async {
    if (textOf(item['request_type']) != 'janitorial') {
      await api.post('/attendance/manual-requests', {
        'client_request_id': textOf(item['client_request_id']),
        if (item['request_type'] != null) 'request_type': item['request_type'],
        if (item['reason'] != null) 'reason': item['reason'],
        'shifts': item['shifts'] ?? const [],
      });
      return;
    }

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
      if (shift['janitorial_group_id'] != null) {
        fields['shifts[$index][janitorial_group_id]'] = textOf(shift['janitorial_group_id']);
      }
      fields['shifts[$index][before_captured_at]'] = textOf(shift['before_captured_at']);
      fields['shifts[$index][after_captured_at]'] = textOf(shift['after_captured_at']);
      fields['shifts[$index][capture_source]'] = 'live_camera';
      files.add(await http.MultipartFile.fromPath(
        'shifts[$index][before_photo]',
        textOf(shift['before_photo_path']),
        filename: 'before.jpg',
        contentType: MediaType('image', 'jpeg'),
      ));
      files.add(await http.MultipartFile.fromPath(
        'shifts[$index][after_photo]',
        textOf(shift['after_photo_path']),
        filename: 'after.jpg',
        contentType: MediaType('image', 'jpeg'),
      ));
    }
    await api.upload('/attendance/manual-requests', fields: fields, files: files);
  }

  Future<void> _save(List<Map<String, dynamic>> rows) async {
    await (await _prefs()).setString(_prefsKey, jsonEncode(rows));
  }

  String textOf(dynamic value) => value == null ? '' : value.toString();
}

Future<Directory> offlinePhotoDirectory(String requestId) async {
  final root = await getApplicationSupportDirectory();
  final folder = Directory('${root.path}/offline_attendance/$requestId');
  await folder.create(recursive: true);
  return folder;
}

Future<String> saveOfflinePhoto(String requestId, int index, String phase, List<int> bytes) async {
  final folder = await offlinePhotoDirectory(requestId);
  final file = File('${folder.path}/$index-$phase.jpg');
  await file.writeAsBytes(bytes, flush: true);
  return file.path;
}

Future<void> deleteStoredPhotos(Map<String, dynamic> item) async {
  final requestId = item['client_request_id']?.toString() ?? '';
  if (requestId.isNotEmpty) {
    final root = await getApplicationSupportDirectory();
    final folder = Directory('${root.path}/offline_attendance/$requestId');
    if (await folder.exists()) {
      await folder.delete(recursive: true);
      return;
    }
  }
  for (final shift in asMaps(item['shifts'])) {
    for (final key in ['before_photo_path', 'after_photo_path']) {
      final path = shift[key]?.toString() ?? '';
      if (path.isEmpty) continue;
      final file = File(path);
      if (await file.exists()) await file.delete();
    }
  }
}

String plusFourHours(String time) {
  final parts = time.split(':');
  final hour = int.tryParse(parts.isNotEmpty ? parts[0] : '') ?? 0;
  final minute = int.tryParse(parts.length > 1 ? parts[1] : '') ?? 0;
  final total = (hour * 60 + minute + 240) % (24 * 60);
  final nextHour = (total ~/ 60).toString().padLeft(2, '0');
  final nextMinute = (total % 60).toString().padLeft(2, '0');
  return '$nextHour:$nextMinute';
}
