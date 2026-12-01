import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/json_util.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_provider.dart';

const _days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _duties = ['Clerical Work', 'Library Assistant', 'Lab Assistant', 'Cleaning', 'Janitorial', 'Event Setup'];

class ScheduleSubmissionPanel extends StatefulWidget {
  const ScheduleSubmissionPanel({super.key});

  @override
  State<ScheduleSubmissionPanel> createState() => _ScheduleSubmissionPanelState();
}

class _ScheduleSubmissionPanelState extends State<ScheduleSubmissionPanel> {
  String _kind = 'class';
  final List<_Block> _blocks = [_Block()];
  String? _proofPath;
  String? _proofName;
  List<Map<String, dynamic>> _rows = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final block in _blocks) {
      block.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/schedule-submissions'));
      if (!mounted) return;
      setState(() => _rows = asMaps(data['submissions']));
    } catch (_) {}
  }

  Future<void> _submit() async {
    final pending = _rows.any((row) => textOf(row['kind']) == _kind && textOf(row['status']) == 'Pending');
    if (pending) {
      toast(context, 'Withdraw the schedule that is still waiting before sending another.', error: true);
      return;
    }
    final entries = <Map<String, dynamic>>[];
    for (var index = 0; index < _blocks.length; index++) {
      final block = _blocks[index];
      final label = _blocks.length > 1 ? 'Block ${index + 1}' : 'This block';
      if (block.days.isEmpty) {
        toast(context, '$label needs at least one day.', error: true);
        return;
      }
      if (block.start.text.trim().isEmpty || block.end.text.trim().isEmpty) {
        toast(context, '$label needs a start and end time.', error: true);
        return;
      }
      if (_kind == 'work' && (block.duty ?? '').isEmpty) {
        toast(context, '$label needs a duty type.', error: true);
        return;
      }
      entries.add({
        'days': block.days.toList(),
        'time': '${block.start.text.trim()} - ${block.end.text.trim()}',
        if (_kind == 'work') 'duty_type': block.duty,
        if (_kind == 'class') 'subject': block.subject.text.trim(),
        if (_kind == 'class') 'room': block.room.text.trim(),
        if (_kind == 'class') 'instructor': block.instructor.text.trim(),
      });
    }
    final path = _proofPath;
    if (path == null) {
      toast(context, 'Attach a photo or PDF of your ${_kind == 'class' ? 'registration form' : 'duty schedule'}.', error: true);
      return;
    }
    await runAction(context, () async {
      await context.read<AuthProvider>().api.upload(
        '/schedule-submissions',
        fields: {'kind': _kind, 'entries': jsonEncode(entries)},
        files: [await http.MultipartFile.fromPath('proof', path)],
      );
    }, success: 'Schedule submitted. It is not active until it is approved.', reload: () async {
      setState(() {
        _proofPath = null;
        _proofName = null;
      });
      await _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final pending = _rows.where((row) => textOf(row['kind']) == _kind && textOf(row['status']) == 'Pending').toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Submit a schedule'),
        const Text('Class schedules go to the office supervisor. Duty schedules go to the WSPO coordinator. They stay pending until approved.'),
        const SizedBox(height: 8),
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'class', label: Text('Class')),
            ButtonSegment(value: 'work', label: Text('Duty')),
          ],
          selected: {_kind},
          onSelectionChanged: (value) => setState(() => _kind = value.first),
        ),
        const SizedBox(height: 8),
        for (var index = 0; index < _blocks.length; index++) ...[
          Text('Block ${index + 1}', style: const TextStyle(fontWeight: FontWeight.w800)),
          Wrap(
            spacing: 6,
            children: [
              for (final day in _days)
                FilterChip(
                  label: Text(day.substring(0, 3)),
                  selected: _blocks[index].days.contains(day),
                  onSelected: (selected) => setState(() {
                    if (selected) {
                      _blocks[index].days.add(day);
                    } else {
                      _blocks[index].days.remove(day);
                    }
                  }),
                ),
            ],
          ),
          Row(children: [
            Expanded(child: ClockField(controller: _blocks[index].start, label: 'Start')),
            const SizedBox(width: 8),
            Expanded(child: ClockField(controller: _blocks[index].end, label: 'End')),
          ]),
          if (_kind == 'class') ...[
            TextField(controller: _blocks[index].subject, decoration: const InputDecoration(labelText: 'Subject')),
            TextField(controller: _blocks[index].room, decoration: const InputDecoration(labelText: 'Room')),
            TextField(controller: _blocks[index].instructor, decoration: const InputDecoration(labelText: 'Instructor')),
          ] else
            DropdownButtonFormField<String>(
              initialValue: _blocks[index].duty,
              decoration: const InputDecoration(labelText: 'Duty type'),
              items: _duties.map((duty) => DropdownMenuItem(value: duty, child: Text(duty))).toList(),
              onChanged: (value) => setState(() => _blocks[index].duty = value),
            ),
          if (_blocks.length > 1)
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: () => setState(() {
                  _blocks.removeAt(index).dispose();
                }),
                child: const Text('Remove block'),
              ),
            ),
        ],
        Wrap(spacing: 8, children: [
          OutlinedButton(onPressed: () => setState(() => _blocks.add(_Block())), child: const Text('Add block')),
          OutlinedButton(
            onPressed: () async {
              final file = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: ['pdf', 'jpg', 'jpeg', 'png']);
              if (file == null) return;
              setState(() {
                _proofPath = file.path;
                _proofName = file.name;
              });
            },
            child: Text(_proofName ?? 'Attach proof'),
          ),
        ]),
        const SizedBox(height: 8),
        FilledButton(onPressed: _submit, child: const Text('Submit schedule')),
        if (pending.isNotEmpty) ...[
          const SizedBox(height: 8),
          for (final row in pending)
            RecordCard(
              title: '${textOf(row['kind']) == 'class' ? 'Class' : 'Duty'} schedule waiting',
              subtitle: textOf(row['summary'] ?? row['created_at']),
              trailing: 'Pending',
              children: [
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => runAction(
                      context,
                      () => context.read<AuthProvider>().api.delete('/schedule-submissions/${row['id']}'),
                      success: 'Submission withdrawn.',
                      reload: _load,
                    ),
                    child: const Text('Withdraw'),
                  ),
                ),
              ],
            ),
        ],
      ],
    );
  }
}

class _Block {
  final days = <String>{};
  final start = TextEditingController(text: '08:00');
  final end = TextEditingController(text: '12:00');
  final subject = TextEditingController();
  final room = TextEditingController();
  final instructor = TextEditingController();
  String? duty = _duties.first;

  void dispose() {
    start.dispose();
    end.dispose();
    subject.dispose();
    room.dispose();
    instructor.dispose();
  }
}

class ScheduleSubmissionReviewPanel extends StatefulWidget {
  const ScheduleSubmissionReviewPanel({super.key});

  @override
  State<ScheduleSubmissionReviewPanel> createState() => _ScheduleSubmissionReviewPanelState();
}

class _ScheduleSubmissionReviewPanelState extends State<ScheduleSubmissionReviewPanel> {
  bool _canReview = false;
  List<Map<String, dynamic>> _rows = [];
  final _omitted = <int, Set<int>>{};
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/schedule-submissions/review'));
      if (!mounted) return;
      setState(() {
        _canReview = data['can_review'] == true;
        _rows = asMaps(data['submissions']);
        _loaded = true;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _canReview = error.statusCode == 403 ? false : _canReview;
        _loaded = true;
      });
    } catch (_) {
      if (mounted) setState(() => _loaded = true);
    }
  }

  Future<void> _decide(Map<String, dynamic> row, String action) async {
    final id = numOf(row['id']).toInt();
    final entries = asMaps(row['entries']);
    final leftOut = action == 'approve' ? (_omitted[id] ?? {}).toList() : <int>[];
    if (action == 'approve' && leftOut.length >= entries.length && entries.isNotEmpty) {
      toast(context, 'Leave at least one block, or decline the whole submission.', error: true);
      return;
    }
    String note = '';
    if (action == 'reject' || leftOut.isNotEmpty) {
      final entered = await promptText(context, action == 'reject' ? 'Why is this declined?' : 'Why are these blocks left out?');
      if (entered == null || !mounted) return;
      note = entered;
    }
    await runAction(
      context,
      () => context.read<AuthProvider>().api.patch('/schedule-submissions/$id', {
        'action': action,
        'note': note,
        'omit_entry_ids': leftOut,
      }),
      success: 'Decision saved.',
      reload: _load,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded || !_canReview) return const SizedBox.shrink();
    final pending = _rows.where((row) => textOf(row['status']) == 'Pending').toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Schedule submissions'),
        const Text('Office supervisors approve class schedules. The WSPO coordinator approves duty schedules. Leave out a mistaken block, add a note, then approve the rest.'),
        if (pending.isEmpty) const EmptyNote('No schedules are waiting.'),
        for (final row in pending)
          RecordCard(
            title: '${personName(row, 'student')} · ${textOf(row['kind']) == 'class' ? 'Class' : 'Duty'}',
            subtitle: textOf(row['office'] ?? row['department'], ''),
            trailing: 'Pending',
            children: [
              for (final entry in asMaps(row['entries']))
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: !(_omitted[numOf(row['id']).toInt()] ?? {}).contains(numOf(entry['id']).toInt()),
                  title: Text('${textOf(entry['days'] is List ? (entry['days'] as List).join(', ') : entry['day'])} · ${textOf(entry['time'])}'),
                  subtitle: Text(textOf(entry['subject'] ?? entry['duty_type'], '')),
                  onChanged: (checked) => setState(() {
                    final id = numOf(row['id']).toInt();
                    final entryId = numOf(entry['id']).toInt();
                    final set = _omitted.putIfAbsent(id, () => {});
                    if (checked == true) {
                      set.remove(entryId);
                    } else {
                      set.add(entryId);
                    }
                  }),
                ),
              Row(children: [
                TextButton(onPressed: () => _decide(row, 'approve'), child: const Text('Approve')),
                TextButton(onPressed: () => _decide(row, 'reject'), child: const Text('Decline')),
              ]),
            ],
          ),
      ],
    );
  }
}

class GoogleCalendarCard extends StatefulWidget {
  const GoogleCalendarCard({super.key, this.scope = 'personal'});

  final String scope;

  @override
  State<GoogleCalendarCard> createState() => _GoogleCalendarCardState();
}

class _GoogleCalendarCardState extends State<GoogleCalendarCard> {
  Map<String, dynamic> _status = {};
  Map<String, dynamic> _link = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final api = context.read<AuthProvider>().api;
    try {
      final status = asMap(await api.get('/calendar/google/status'));
      Map<String, dynamic> link = {};
      try {
        link = asMap(await api.get('/calendar/google', {'scope': widget.scope}));
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        _status = status;
        _link = link;
      });
    } catch (_) {}
  }

  Future<void> _open(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return;
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      await Clipboard.setData(ClipboardData(text: url));
      if (mounted) toast(context, 'Link copied.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final connected = _status['connected'] == true;
    final email = textOf(_status['email'], '');
    return RecordCard(
      title: 'Google Calendar',
      subtitle: connected
          ? 'Connected${email.isEmpty ? '' : ' to $email'}. Duty, class, and holiday changes appear there when they are saved.'
          : 'Connect Google Calendar, or subscribe with the calendar feed.',
      children: [
        Wrap(spacing: 8, children: [
          if (!connected)
            TextButton(
              onPressed: () async {
                final data = asMap(await context.read<AuthProvider>().api.get('/calendar/google/connect'));
                final url = textOf(data['url'], '');
                if (url.isEmpty) {
                  if (context.mounted) toast(context, 'Google Calendar is not configured on the server.', error: true);
                  return;
                }
                await _open(url);
              },
              child: const Text('Connect Google'),
            ),
          if (connected)
            TextButton(
              onPressed: () => runAction(
                context,
                () => context.read<AuthProvider>().api.delete('/calendar/google/connection'),
                success: 'Google Calendar disconnected.',
                reload: _load,
              ),
              child: const Text('Disconnect'),
            ),
          if (textOf(_link['google_url'], '').isNotEmpty)
            TextButton(onPressed: () => _open(textOf(_link['google_url'])), child: const Text('Subscribe in Google')),
          TextButton(onPressed: _load, child: const Text('Refresh status')),
        ]),
      ],
    );
  }
}
