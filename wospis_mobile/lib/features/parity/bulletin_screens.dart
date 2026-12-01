import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/json_util.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_provider.dart';

class BulletinBoard extends StatefulWidget {
  const BulletinBoard({super.key});

  @override
  State<BulletinBoard> createState() => _BulletinBoardState();
}

class _BulletinBoardState extends State<BulletinBoard> {
  List<Map<String, dynamic>> _rows = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/bulletins/mine'));
      if (!mounted) return;
      setState(() => _rows = asMaps(data['bulletins']));
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    if (_rows.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Announcements'),
        for (final row in _rows)
          RecordCard(
            title: textOf(row['title']),
            subtitle: textOf(row['message']),
            trailing: priorityLabel(textOf(row['priority'], 'normal')),
            children: [
              Text('From ${textOf(row['author'], 'Super Admin')}'),
              if (textOf(row['expires_at'], '').isNotEmpty) Text('Until ${whenOf(row['expires_at'])}'),
            ],
          ),
        const SizedBox(height: 8),
      ],
    );
  }
}

class BulletinPopup extends StatefulWidget {
  const BulletinPopup({super.key});

  @override
  State<BulletinPopup> createState() => _BulletinPopupState();
}

class _BulletinPopupState extends State<BulletinPopup> {
  List<Map<String, dynamic>> _rows = [];
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _load();
    _timer = Timer.periodic(const Duration(seconds: 15), (_) => _load());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = asMap(await context.read<AuthProvider>().api.get('/bulletins/mine'));
      if (!mounted) return;
      setState(() => _rows = asMaps(data['bulletins']));
    } catch (_) {}
  }

  Future<void> _dismiss(Map<String, dynamic> row) async {
    setState(() => _rows = [
          for (final item in _rows)
            if (item['id'] == row['id']) {...item, 'dismissed': true} else item,
        ]);
    try {
      await context.read<AuthProvider>().api.post('/bulletins/${row['id']}/dismiss');
    } catch (_) {
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final popups = _rows.where((row) {
      final priority = textOf(row['priority'], '');
      return (priority == 'urgent' || priority == 'special') && row['dismissed'] != true;
    }).toList();
    if (popups.isEmpty) return const SizedBox.shrink();
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final row in popups.take(3))
          Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text(priorityLabel(textOf(row['priority'])), style: const TextStyle(fontWeight: FontWeight.w800, color: kBlue))),
                      IconButton(onPressed: () => _dismiss(row), icon: const Icon(Icons.close)),
                    ],
                  ),
                  Text(textOf(row['title']), style: const TextStyle(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 4),
                  Text(textOf(row['message'])),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class BulletinManagementScreen extends StatefulWidget {
  const BulletinManagementScreen({super.key});

  @override
  State<BulletinManagementScreen> createState() => _BulletinManagementScreenState();
}

class _BulletinManagementScreenState extends State<BulletinManagementScreen> {
  final _title = TextEditingController();
  final _message = TextEditingController();
  final _search = TextEditingController();
  String _priority = 'normal';
  String _audience = 'everyone';
  final _years = <int>{};
  final _offices = <String>{};
  final _students = <Map<String, dynamic>>[];
  List<String> _officeOptions = [];
  List<Map<String, dynamic>> _matches = [];
  List<Map<String, dynamic>> _sent = [];
  DateTime _expires = DateTime.now().add(const Duration(days: 7));
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _title.dispose();
    _message.dispose();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final api = context.read<AuthProvider>().api;
    try {
      final sent = asMap(await api.get('/admin/bulletins'));
      final offices = asMap(await api.get('/admin/bulletins/offices'));
      if (!mounted) return;
      setState(() {
        _sent = asMaps(sent['bulletins']);
        _officeOptions = [
          for (final name in (offices['offices'] as List? ?? [])) textOf(name, ''),
        ].where((name) => name.isNotEmpty).toList();
        _loading = false;
      });
    } catch (error) {
      if (mounted) {
        setState(() => _loading = false);
        toast(context, errorText(error), error: true);
      }
    }
  }

  Future<void> _findStudents() async {
    final data = asMap(await context.read<AuthProvider>().api.get('/admin/bulletins/students', {
      if (_search.text.trim().isNotEmpty) 'q': _search.text.trim(),
    }));
    if (!mounted) return;
    setState(() => _matches = asMaps(data['students']));
  }

  Future<void> _publish() async {
    final title = _title.text.trim();
    final message = _message.text.trim();
    if (title.isEmpty || message.isEmpty) {
      toast(context, 'Title and message are required.', error: true);
      return;
    }
    if (_audience == 'year_level' && _years.isEmpty) {
      toast(context, 'Choose at least one year level.', error: true);
      return;
    }
    if (_audience == 'office' && _offices.isEmpty) {
      toast(context, 'Choose at least one office.', error: true);
      return;
    }
    if (_audience == 'students' && _students.isEmpty) {
      toast(context, 'Choose at least one student.', error: true);
      return;
    }
    final expires = _expires.toIso8601String();
    await runAction(context, () => context.read<AuthProvider>().api.post('/admin/bulletins', {
          'title': title,
          'message': message,
          'priority': _priority,
          'audience': _audience,
          if (_audience == 'year_level') 'year_levels': _years.toList(),
          if (_audience == 'office') 'offices': _offices.toList(),
          if (_audience == 'students') 'user_ids': [for (final student in _students) student['id']],
          'expires_at': expires,
        }), success: 'Bulletin sent.', reload: () async {
      _title.clear();
      _message.clear();
      setState(() {
        _priority = 'normal';
        _audience = 'everyone';
        _years.clear();
        _offices.clear();
        _students.clear();
      });
      await _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return PageBody(
      onRefresh: _load,
      children: [
        const SectionTitle('Send a bulletin'),
        const Text('Recipients see it on the dashboard and in notifications. Urgent and special bulletins also pop up.'),
        const SizedBox(height: 8),
        TextField(controller: _title, decoration: const InputDecoration(labelText: 'Title')),
        const SizedBox(height: 8),
        TextField(controller: _message, decoration: const InputDecoration(labelText: 'Message'), maxLines: 4),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          initialValue: _priority,
          decoration: const InputDecoration(labelText: 'Priority'),
          items: const [
            DropdownMenuItem(value: 'normal', child: Text('Normal')),
            DropdownMenuItem(value: 'urgent', child: Text('Urgent popup')),
            DropdownMenuItem(value: 'special', child: Text('Special popup')),
          ],
          onChanged: (value) => setState(() => _priority = value ?? 'normal'),
        ),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          initialValue: _audience,
          decoration: const InputDecoration(labelText: 'Audience'),
          items: const [
            DropdownMenuItem(value: 'everyone', child: Text('Everyone')),
            DropdownMenuItem(value: 'year_level', child: Text('Year level')),
            DropdownMenuItem(value: 'office', child: Text('Office')),
            DropdownMenuItem(value: 'students', child: Text('Selected students')),
          ],
          onChanged: (value) => setState(() => _audience = value ?? 'everyone'),
        ),
        if (_audience == 'year_level')
          Wrap(
            spacing: 8,
            children: [
              for (final year in [1, 2, 3, 4])
                FilterChip(
                  label: Text(_yearLabel(year)),
                  selected: _years.contains(year),
                  onSelected: (selected) => setState(() {
                    if (selected) {
                      _years.add(year);
                    } else {
                      _years.remove(year);
                    }
                  }),
                ),
            ],
          ),
        if (_audience == 'office')
          Wrap(
            spacing: 8,
            children: [
              for (final office in _officeOptions)
                FilterChip(
                  label: Text(office),
                  selected: _offices.contains(office),
                  onSelected: (selected) => setState(() {
                    if (selected) {
                      _offices.add(office);
                    } else {
                      _offices.remove(office);
                    }
                  }),
                ),
            ],
          ),
        if (_audience == 'students') ...[
          const SizedBox(height: 8),
          TextField(
            controller: _search,
            decoration: InputDecoration(
              labelText: 'Find students',
              suffixIcon: IconButton(onPressed: _findStudents, icon: const Icon(Icons.search)),
            ),
            onSubmitted: (_) => _findStudents(),
          ),
          for (final student in _matches)
            ListTile(
              title: Text(textOf(student['name'])),
              subtitle: Text(textOf(student['student_id_number'], '')),
              trailing: Icon(_students.any((row) => row['id'] == student['id']) ? Icons.check_circle : Icons.add_circle_outline),
              onTap: () => setState(() {
                if (_students.any((row) => row['id'] == student['id'])) {
                  _students.removeWhere((row) => row['id'] == student['id']);
                } else {
                  _students.add(student);
                }
              }),
            ),
          if (_students.isNotEmpty) Text('${_students.length} selected'),
        ],
        const SizedBox(height: 8),
        ListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Open until'),
          subtitle: Text(whenOf(_expires.toIso8601String())),
          trailing: const Icon(Icons.event),
          onTap: () async {
            final date = await showDatePicker(
              context: context,
              initialDate: _expires,
              firstDate: DateTime.now(),
              lastDate: DateTime.now().add(const Duration(days: 730)),
            );
            if (date == null || !context.mounted) return;
            final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_expires));
            if (time == null) return;
            setState(() => _expires = DateTime(date.year, date.month, date.day, time.hour, time.minute));
          },
        ),
        FilledButton(onPressed: _publish, child: const Text('Send bulletin')),
        const SectionTitle('Sent bulletins'),
        if (_loading) const LinearProgressIndicator(),
        if (!_loading && _sent.isEmpty) const EmptyNote('No bulletins sent yet.'),
        for (final row in _sent)
          RecordCard(
            title: textOf(row['title']),
            subtitle: '${textOf(row['message'])}\n${_audienceLabel(row)} · ${row['delivered_count'] ?? 0} recipients',
            trailing: row['active'] == false ? 'Expired' : priorityLabel('${row['priority'] ?? 'normal'}'),
            children: [
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () async {
                    if (!await confirm(context, 'Remove “${textOf(row['title'])}”? Recipients stop seeing it immediately.')) return;
                    if (!context.mounted) return;
                    await runAction(context, () => context.read<AuthProvider>().api.delete('/admin/bulletins/${row['id']}'), success: 'Bulletin removed.', reload: _load);
                  },
                  child: const Text('Remove'),
                ),
              ),
            ],
          ),
      ],
    );
  }
}

String _yearLabel(int year) {
  return ['1st year', '2nd year', '3rd year', '4th year'][year - 1];
}

String priorityLabel(String priority) {
  if (priority == 'urgent') return 'Urgent';
  if (priority == 'special') return 'Special';
  return 'Announcement';
}

String _audienceLabel(Map<String, dynamic> row) {
  final audience = textOf(row['audience'], '');
  if (audience == 'everyone') return 'Everyone';
  if (audience == 'year_level') return 'Year levels';
  if (audience == 'office') return 'Offices';
  if (audience == 'students') return 'Selected students';
  return audience;
}
