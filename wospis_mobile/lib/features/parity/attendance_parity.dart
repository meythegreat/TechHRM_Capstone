import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api/api_client.dart';
import '../../core/json_util.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_provider.dart';

class ClassClockInRequestForm extends StatefulWidget {
  const ClassClockInRequestForm({super.key, this.clockedIn = false});

  final bool clockedIn;

  @override
  State<ClassClockInRequestForm> createState() => _ClassClockInRequestFormState();
}

class _ClassClockInRequestFormState extends State<ClassClockInRequestForm> {
  List<Map<String, dynamic>> _classes = [];
  List<Map<String, dynamic>> _rows = [];
  int? _scheduleId;
  final _reason = TextEditingController();
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final api = context.read<AuthProvider>().api;
    try {
      final classes = asMap(await api.get('/attendance/class-clock-in-requests/classes'));
      final mine = asMap(await api.get('/attendance/class-clock-in-requests/mine'));
      if (!mounted) return;
      final options = asMaps(classes['classes']);
      setState(() {
        _classes = options;
        _rows = asMaps(mine['requests']);
        _scheduleId ??= _pick(options);
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  int? _pick(List<Map<String, dynamic>> options) {
    for (final row in options) {
      if (row['in_session'] == true) return numOf(row['id']).toInt();
    }
    if (options.isEmpty) return null;
    return numOf(options.first['id']).toInt();
  }

  Map<String, dynamic>? get _selected {
    for (final row in _classes) {
      if (numOf(row['id']).toInt() == _scheduleId) return row;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const SizedBox.shrink();
    if (_classes.isEmpty && _rows.isEmpty) return const SizedBox.shrink();
    final pending = _rows.any((row) => textOf(row['status']) == 'Pending');
    final selected = _selected;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Class-hours clock-in'),
        const Text('Ask to start duty while a scheduled class is not meeting. Approval clocks you in. Hours are added when you clock out.'),
        const SizedBox(height: 8),
        if (_classes.isNotEmpty)
          DropdownButtonFormField<int>(
            initialValue: _scheduleId,
            decoration: const InputDecoration(labelText: 'Class'),
            items: [
              for (final row in _classes)
                DropdownMenuItem(
                  value: numOf(row['id']).toInt(),
                  child: Text('${textOf(row['label'])}${row['in_session'] == true ? ' · in session' : ''}'),
                ),
            ],
            onChanged: (value) => setState(() => _scheduleId = value),
          ),
        TextField(controller: _reason, decoration: const InputDecoration(labelText: 'Why the class is not meeting'), maxLines: 2),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: selected == null || selected['in_session'] != true || pending || widget.clockedIn
              ? null
              : () async {
                  if (_reason.text.trim().isEmpty) {
                    toast(context, 'Say why the class is not meeting.', error: true);
                    return;
                  }
                  await runAction(
                    context,
                    () => context.read<AuthProvider>().api.post('/attendance/class-clock-in-requests', {
                      'schedule_id': selected['id'],
                      'reason': _reason.text.trim(),
                    }),
                    success: 'Request submitted.',
                    reload: () async {
                      _reason.clear();
                      await _load();
                    },
                  );
                },
          child: Text(widget.clockedIn ? 'Already clocked in' : pending ? 'Request waiting' : 'Request clock-in'),
        ),
        if (selected != null && selected['in_session'] != true)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text('You can request this clock-in only while that class is meeting.'),
          ),
        for (final row in _rows)
          RecordCard(
            title: textOf(asMap(row['class'])['label'] ?? asMap(row['class'])['subject']),
            subtitle: textOf(row['reason']),
            trailing: textOf(row['status']),
            children: [
              if (textOf(row['status']) == 'Pending')
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => runAction(
                      context,
                      () => context.read<AuthProvider>().api.delete('/attendance/class-clock-in-requests/${row['id']}'),
                      success: 'Request cancelled.',
                      reload: _load,
                    ),
                    child: const Text('Cancel'),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}

class ClassClockInReviewPanel extends StatefulWidget {
  const ClassClockInReviewPanel({super.key});

  @override
  State<ClassClockInReviewPanel> createState() => _ClassClockInReviewPanelState();
}

class _ClassClockInReviewPanelState extends State<ClassClockInReviewPanel> {
  List<Map<String, dynamic>> _rows = [];
  bool _hidden = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/attendance/class-clock-in-requests'));
      if (!mounted) return;
      setState(() {
        _rows = asMaps(data['requests']);
        _hidden = false;
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _hidden = error.statusCode == 403);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    if (_hidden) return const SizedBox.shrink();
    final pending = _rows.where((row) => textOf(row['status']) == 'Pending').toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Class Hrs Requests'),
        const Text('Approving a request clocks that student in. Hours are credited when they clock out.'),
        if (_rows.isEmpty) const EmptyNote('No class-hours clock-in requests.'),
        for (final row in [...pending, ..._rows.where((row) => textOf(row['status']) != 'Pending')])
          RecordCard(
            title: textOf(row['student_name']),
            subtitle: '${textOf(asMap(row['class'])['label'])}\n${textOf(row['reason'])}',
            trailing: textOf(row['status']),
            children: [
              if (textOf(row['status']) == 'Pending')
                Row(children: [
                  TextButton(
                    onPressed: () => runAction(
                      context,
                      () => context.read<AuthProvider>().api.patch('/attendance/class-clock-in-requests/${row['id']}', {'status': 'Approved'}),
                      success: 'Request approved. The student is clocked in.',
                      reload: _load,
                    ),
                    child: const Text('Approve'),
                  ),
                  TextButton(
                    onPressed: () => runAction(
                      context,
                      () => context.read<AuthProvider>().api.patch('/attendance/class-clock-in-requests/${row['id']}', {'status': 'Rejected'}),
                      success: 'Request declined.',
                      reload: _load,
                    ),
                    child: const Text('Decline'),
                  ),
                ]),
            ],
          ),
      ],
    );
  }
}

class JanitorialFinalPanel extends StatefulWidget {
  const JanitorialFinalPanel({super.key});

  @override
  State<JanitorialFinalPanel> createState() => _JanitorialFinalPanelState();
}

class _JanitorialFinalPanelState extends State<JanitorialFinalPanel> {
  List<Map<String, dynamic>> _entries = [];
  List<Map<String, dynamic>> _requests = [];
  List<Map<String, dynamic>> _absences = [];
  bool _immediate = false;
  bool _hidden = true;
  final _reason = TextEditingController();
  DateTime _date = DateTime.now().add(const Duration(days: 1));

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/attendance/janitorial-final-reviews'));
      if (!mounted) return;
      final entries = asMaps(data['entries']);
      final requests = asMaps(data['requests']);
      final immediate = data['is_immediate_supervisor'] == true;
      setState(() {
        _entries = entries;
        _requests = requests;
        _immediate = immediate;
        _absences = asMaps(data['reports']).isNotEmpty
            ? asMaps(data['reports'])
            : [
                for (final date in (data['absences'] as List? ?? [])) {'date': date, 'reason': ''},
              ];
        _hidden = !immediate && entries.isEmpty && requests.isEmpty;
      });
    } catch (_) {
      if (mounted) setState(() => _hidden = true);
    }
  }

  bool _waiting(String? status) {
    final value = (status ?? '').toLowerCase();
    return value == 'recommended' || value == 'leader_declined' || value == 'awaiting_final';
  }

  @override
  Widget build(BuildContext context) {
    if (_hidden) return const SizedBox.shrink();
    final entries = _entries.where((row) => _waiting(textOf(row['status'], ''))).toList();
    final requests = _requests.where((row) => textOf(row['status']) == 'Recommended').toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Janitorial approval'),
        Text(entries.isEmpty && requests.isEmpty
            ? 'No janitorial decisions are waiting.'
            : 'Give the final say on leader recommendations. Accepting records the hours.'),
        for (final row in entries)
          RecordCard(
            title: textOf(row['student_name']),
            subtitle: '${textOf(row['group_name'])} · ${textOf(row['area'])}\nIn ${whenOf(row['time_in'])} · Out ${whenOf(row['time_out'])}',
            trailing: textOf(row['leader_decision'] ?? row['status']),
            children: [
              Row(children: [
                TextButton(
                  onPressed: () => runAction(
                    context,
                    () => context.read<AuthProvider>().api.patch('/attendance/janitorial-reviews/${row['id']}', {'status': 'accepted'}),
                    success: 'Accepted.',
                    reload: _load,
                  ),
                  child: const Text('Accept'),
                ),
                TextButton(
                  onPressed: () => runAction(
                    context,
                    () => context.read<AuthProvider>().api.patch('/attendance/janitorial-reviews/${row['id']}', {'status': 'rejected'}),
                    success: 'Declined.',
                    reload: _load,
                  ),
                  child: const Text('Decline'),
                ),
              ]),
            ],
          ),
        for (final row in requests)
          RecordCard(
            title: '${textOf(row['student_name'])} · offline',
            subtitle: textOf(row['reason']),
            trailing: textOf(row['leader_decision'] ?? row['status']),
            children: [
              Row(children: [
                TextButton(
                  onPressed: () => runAction(
                    context,
                    () => context.read<AuthProvider>().api.patch('/attendance/janitorial-offline-requests/${row['id']}', {'status': 'Approved'}),
                    success: 'Approved.',
                    reload: _load,
                  ),
                  child: const Text('Accept'),
                ),
                TextButton(
                  onPressed: () => runAction(
                    context,
                    () => context.read<AuthProvider>().api.patch('/attendance/janitorial-offline-requests/${row['id']}', {'status': 'Rejected'}),
                    success: 'Declined.',
                    reload: _load,
                  ),
                  child: const Text('Decline'),
                ),
              ]),
            ],
          ),
        if (_immediate) ...[
          const SectionTitle('Report an absence'),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Date'),
            subtitle: Text(_date.toIso8601String().split('T').first),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: _date,
                firstDate: DateTime.now(),
                lastDate: DateTime.now().add(const Duration(days: 60)),
              );
              if (picked != null) setState(() => _date = picked);
            },
          ),
          TextField(controller: _reason, decoration: const InputDecoration(labelText: 'Reason'), maxLines: 2),
          FilledButton(
            onPressed: () => runAction(
              context,
              () => context.read<AuthProvider>().api.post('/attendance/janitorial-immediate-absence', {
                'dates': [_date.toIso8601String().split('T').first],
                'absent': true,
                'reason': _reason.text.trim(),
              }),
              success: 'Absence reported.',
              reload: () async {
                _reason.clear();
                await _load();
              },
            ),
            child: const Text('Report absence'),
          ),
          for (final row in _absences)
            RecordCard(
              title: textOf(row['date']),
              subtitle: textOf(row['reason'], 'No reason recorded'),
              children: [
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => runAction(
                      context,
                      () => context.read<AuthProvider>().api.post('/attendance/janitorial-immediate-absence', {
                        'dates': [textOf(row['date'])],
                        'absent': false,
                      }),
                      success: 'Absence removed.',
                      reload: _load,
                    ),
                    child: const Text('Remove'),
                  ),
                ),
              ],
            ),
        ],
      ],
    );
  }
}

class JanitorialFinalScreen extends StatelessWidget {
  const JanitorialFinalScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const PageBody(children: [JanitorialFinalPanel()]);
  }
}
