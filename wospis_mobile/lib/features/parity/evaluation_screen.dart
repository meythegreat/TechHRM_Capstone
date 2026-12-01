import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/json_util.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_provider.dart';

class EvaluationScreen extends StatefulWidget {
  const EvaluationScreen({super.key});

  @override
  State<EvaluationScreen> createState() => _EvaluationScreenState();
}

class _EvaluationScreenState extends State<EvaluationScreen> {
  Map<String, dynamic> _meta = {};
  List<Map<String, dynamic>> _rows = [];
  List<Map<String, dynamic>> _students = [];
  String? _department;
  int? _studentId;
  final _ratings = <String, String>{};
  final _comments = TextEditingController();
  final _evaluatedBy = TextEditingController();
  final _attestedBy = TextEditingController();
  String? _recommendation;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _comments.dispose();
    _evaluatedBy.dispose();
    _attestedBy.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final api = context.read<AuthProvider>().api;
    try {
      final meta = asMap(await api.get('/evaluations/meta'));
      final list = asMap(await api.get('/evaluations'));
      final departments = [
        for (final name in (meta['departments'] as List? ?? [])) textOf(name, ''),
      ].where((name) => name.isNotEmpty).toList();
      _department ??= departments.isEmpty ? null : departments.first;
      if (mounted) {
        setState(() {
          _meta = meta;
          _rows = asMaps(list['evaluations']);
          _loading = false;
        });
      }
      await _loadStudents();
    } catch (error) {
      if (mounted) {
        setState(() => _loading = false);
        toast(context, errorText(error), error: true);
      }
    }
  }

  Future<void> _loadStudents() async {
    if (_meta['can_file'] != true || (_department ?? '').isEmpty) return;
    final data = asMap(await context.read<AuthProvider>().api.get('/evaluations/candidates', {'department': _department!}));
    if (!mounted) return;
    final students = asMaps(data['students']);
    setState(() {
      _students = students;
      if (!students.any((row) => numOf(row['id']).toInt() == _studentId)) {
        _studentId = students.isEmpty ? null : numOf(students.first['id']).toInt();
      }
    });
  }

  Future<void> _file() async {
    final standards = asMaps(_meta['standards']);
    if (standards.any((standard) => (_ratings[textOf(standard['id'], '')] ?? '').isEmpty)) {
      toast(context, 'Choose one rating for every performance standard.', error: true);
      return;
    }
    if ((_recommendation ?? '').isEmpty) {
      toast(context, 'Choose one recommendation.', error: true);
      return;
    }
    if (_studentId == null || _evaluatedBy.text.trim().isEmpty || _attestedBy.text.trim().isEmpty) {
      toast(context, 'Student, evaluated-by, and attested-by are required.', error: true);
      return;
    }
    await runAction(context, () => context.read<AuthProvider>().api.post('/evaluations', {
          'department': _department,
          'student_id': _studentId,
          'ratings': _ratings,
          'comments': _comments.text.trim(),
          'recommendation': _recommendation,
          'evaluated_by_name': _evaluatedBy.text.trim(),
          'attested_by_name': _attestedBy.text.trim(),
        }), success: 'Evaluation submitted.', reload: () async {
      _ratings.clear();
      _comments.clear();
      _recommendation = null;
      await _load();
    });
  }

  Future<void> _decide(Map<String, dynamic> row, String status) async {
    String note = '';
    if (status == 'Rejected') {
      final entered = await promptText(context, 'Why is this returned?');
      if (entered == null || !mounted) return;
      note = entered;
    }
    await runAction(
      context,
      () => context.read<AuthProvider>().api.patch('/evaluations/${row['id']}', {
        'status': status,
        'decision_note': note,
      }),
      success: status == 'Approved' ? 'Evaluation approved.' : 'Evaluation returned.',
      reload: _load,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final standards = asMaps(_meta['standards']);
    final ratings = [
      for (final rating in (_meta['ratings'] as List? ?? [])) textOf(rating, ''),
    ].where((rating) => rating.isNotEmpty).toList();
    final recommendations = [
      for (final item in (_meta['recommendations'] as List? ?? [])) textOf(item, ''),
    ].where((item) => item.isNotEmpty).toList();
    final departments = [
      for (final name in (_meta['departments'] as List? ?? [])) textOf(name, ''),
    ].where((name) => name.isNotEmpty).toList();
    final canFile = _meta['can_file'] == true;
    final canDecide = _meta['can_decide'] == true;
    return PageBody(
      onRefresh: _load,
      children: [
        const SectionTitle('Evaluations'),
        if (textOf(_meta['intro'], '').isNotEmpty) Text(textOf(_meta['intro'])),
        if (textOf(_meta['semester_school_year'], '').isNotEmpty)
          Text('${textOf(_meta['semester_school_year'])} · ${textOf(_meta['evaluated_on_label'])}'),
        if (canFile) ...[
          const SizedBox(height: 8),
          if (departments.isNotEmpty)
            DropdownButtonFormField<String>(
              initialValue: _department,
              decoration: const InputDecoration(labelText: 'Office or department'),
              items: departments.map((name) => DropdownMenuItem(value: name, child: Text(name))).toList(),
              onChanged: (value) async {
                setState(() => _department = value);
                await _loadStudents();
              },
            ),
          if (_students.isNotEmpty)
            DropdownButtonFormField<int>(
              initialValue: _studentId,
              decoration: const InputDecoration(labelText: 'Student assistant'),
              items: [
                for (final student in _students)
                  DropdownMenuItem(value: numOf(student['id']).toInt(), child: Text(textOf(student['name']))),
              ],
              onChanged: (value) => setState(() => _studentId = value),
            ),
          if (_students.isEmpty) const EmptyNote('No student assistants are placed in this office.'),
          for (final standard in standards) ...[
            const SizedBox(height: 8),
            Text(textOf(standard['text']), style: const TextStyle(fontWeight: FontWeight.w700)),
            Wrap(
              spacing: 6,
              children: [
                for (final rating in ratings)
                  ChoiceChip(
                    label: Text(rating),
                    selected: _ratings[textOf(standard['id'])] == rating,
                    onSelected: (_) => setState(() => _ratings[textOf(standard['id'])] = rating),
                  ),
              ],
            ),
          ],
          TextField(controller: _comments, decoration: const InputDecoration(labelText: 'Comments'), maxLines: 3),
          if (recommendations.isNotEmpty)
            DropdownButtonFormField<String>(
              initialValue: _recommendation,
              decoration: const InputDecoration(labelText: 'Recommendation'),
              items: recommendations.map((item) => DropdownMenuItem(value: item, child: Text(item))).toList(),
              onChanged: (value) => setState(() => _recommendation = value),
            ),
          TextField(controller: _evaluatedBy, decoration: const InputDecoration(labelText: 'Evaluated by')),
          TextField(controller: _attestedBy, decoration: const InputDecoration(labelText: 'Attested by')),
          const SizedBox(height: 8),
          FilledButton(onPressed: _file, child: const Text('Submit evaluation')),
        ],
        const SectionTitle('Filed evaluations'),
        if (_rows.isEmpty) EmptyNote(canDecide ? 'Nothing is waiting for approval.' : 'No evaluations yet.'),
        for (final row in _rows)
          RecordCard(
            title: personName(asMap(row['student'])),
            subtitle: '${textOf(row['department'])} · ${textOf(row['semester_school_year'])}\n${textOf(row['recommendation'])}',
            trailing: textOf(row['status']),
            children: [
              Text('Evaluated by ${textOf(row['evaluated_by_name'])}'),
              if (textOf(row['comments'], '').isNotEmpty) Text(textOf(row['comments'])),
              if (textOf(row['decision_note'], '').isNotEmpty) Text('Note: ${textOf(row['decision_note'])}'),
              if (canDecide && textOf(row['status']) == 'Pending')
                Row(children: [
                  TextButton(onPressed: () => _decide(row, 'Approved'), child: const Text('Approve')),
                  TextButton(onPressed: () => _decide(row, 'Rejected'), child: const Text('Return')),
                ]),
              if (textOf(row['status']) == 'Draft' && numOf(row['submitted_by_id']).toInt() == context.read<AuthProvider>().userId)
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () async {
                      if (!await confirm(context, 'Delete this draft?')) return;
                      if (!context.mounted) return;
                      await runAction(context, () => context.read<AuthProvider>().api.delete('/evaluations/${row['id']}'), success: 'Draft deleted.', reload: _load);
                    },
                    child: const Text('Delete draft'),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}
