import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite/sqflite.dart';
import 'package:vital/main.dart';

class _RecordingDatabase extends Fake implements Database {
  final rows = <Map<String, Object?>>[
    {'id': 2, 'kind': 'Weight', 'day': '2024-05-10', 'payload': '{"kg":71}'},
    {
      'id': 1,
      'kind': 'Profile',
      'day': '2024-05-01',
      'payload': jsonEncode({
        'name': 'Widget test profile',
        'age': 30,
        'height': 170,
        'start': 70,
        'goal': 70,
        'activity': 1.2,
        'metabolic': 0,
        'protein': 80,
      }),
    },
  ];
  Map<String, Object?>? lastUpdate;

  @override
  Future<List<Map<String, Object?>>> query(
    String table, {
    bool? distinct,
    List<String>? columns,
    String? where,
    List<Object?>? whereArgs,
    String? groupBy,
    String? having,
    String? orderBy,
    int? limit,
    int? offset,
  }) async {
    expect(table, 'entries');
    return rows.map((row) => Map<String, Object?>.of(row)).toList();
  }

  @override
  Future<int> update(
    String table,
    Map<String, Object?> values, {
    String? where,
    List<Object?>? whereArgs,
    ConflictAlgorithm? conflictAlgorithm,
  }) async {
    expect(table, 'entries');
    expect(where, 'id = ?');
    expect(whereArgs, [2]);
    lastUpdate = Map.of(values);
    rows.first.addAll(values);
    return 1;
  }
}

void main() {
  testWidgets('editing a historical weight entry keeps its stored date', (
    tester,
  ) async {
    final db = _RecordingDatabase();
    await tester.pumpWidget(MaterialApp(home: Home(db, () {}, false)));
    await tester.pumpAndSettle();
    final progressControl = find.byWidgetPredicate(
      (widget) =>
          widget is Semantics &&
          widget.properties.identifier == 'vital-nav-progress',
    );
    expect(progressControl, findsOneWidget);
    await tester.tap(progressControl);

    await tester.pumpAndSettle();
    final pastEntry = find.text('2024-05-10');
    await tester.scrollUntilVisible(pastEntry, 120);
    await tester.ensureVisible(pastEntry);
    await tester.pumpAndSettle();
    await tester.tap(pastEntry);
    await tester.pumpAndSettle();

    expect(
      find.byWidgetPredicate(
        (widget) =>
            widget is Semantics &&
            widget.properties.identifier == 'vital-weight-kg',
      ),
      findsOneWidget,
    );
    await tester.enterText(find.byType(TextFormField), '72');
    await tester.tap(find.text('Save'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();

    expect(db.lastUpdate, isNot(contains('day')));
    expect(db.rows.first['day'], '2024-05-10');
    expect(jsonDecode(db.rows.first['payload']! as String), {'kg': 72});
    expect(pastEntry, findsOneWidget);

    await tester.ensureVisible(pastEntry);
    await tester.tap(pastEntry);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField), '73');
    await tester.tap(find.text('Cancel'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(jsonDecode(db.rows.first['payload']! as String), {'kg': 72});
  });

  testWidgets('historical progress excludes later weight entries', (
    tester,
  ) async {
    final db = _RecordingDatabase();
    Map<String, Object?> weight(int id, String day, double kg) => {
      'id': id,
      'kind': 'Weight',
      'day': day,
      'payload': jsonEncode({'kg': kg}),
    };
    db.rows
      ..insert(0, weight(5, '2024-05-20', 95))
      ..insert(2, weight(4, '2024-05-04', 69))
      ..insert(3, weight(3, '2024-05-03', 60));

    await tester.pumpWidget(MaterialApp(home: Home(db, () {}, false)));
    await tester.pumpAndSettle();
    final progressControl = find.byWidgetPredicate(
      (widget) =>
          widget is Semantics &&
          widget.properties.identifier == 'vital-nav-progress',
    );
    expect(progressControl, findsOneWidget);
    await tester.tap(progressControl);

    await tester.pumpAndSettle();

    Future<void> selectDate(String current, String input) async {
      await tester.tap(find.widgetWithText(TextButton, current));
      await tester.pumpAndSettle();
      await tester.tap(
        find.byTooltip(DefaultMaterialLocalizations().inputDateModeButtonLabel),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField), input);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
    }

    await selectDate(day(DateTime.now()), '05/10/2024');
    expect(find.widgetWithText(TextButton, '2024-05-10'), findsOneWidget);
    expect(find.text('71.0 kg → 70 kg'), findsOneWidget);
    expect(find.text('+1.0 kg'), findsOneWidget);
    expect(
      find.text('7-day logged average through 2024-05-10: 70.0 kg'),
      findsOneWidget,
    );

    await selectDate('2024-05-10', '05/02/2024');
    expect(find.text('70.0 kg → 70 kg'), findsOneWidget);
    expect(
      find.text('7-day logged average through 2024-05-02: No records'),
      findsOneWidget,
    );
  });
}
