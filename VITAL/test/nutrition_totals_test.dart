import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:sqflite/sqflite.dart';
import 'package:vital/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vital/nutrition_totals.dart';

class _FoodLogDatabase extends Fake implements Database {
  final rows = <Map<String, Object?>>[
    {
      'id': 1,
      'kind': 'Profile',
      'day': day(DateTime.now()),
      'payload': jsonEncode({
        'name': 'Test profile',
        'age': 30,
        'height': 175,
        'start': 75,
        'goal': 75,
        'activity': 1.2,
        'metabolic': 1,
        'protein': 80,
      }),
    },
  ];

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
  }) async => rows;

  @override
  Future<int> insert(
    String table,
    Map<String, Object?> values, {
    String? nullColumnHack,
    ConflictAlgorithm? conflictAlgorithm,
  }) async {
    final id = rows.length + 1;
    rows.insert(0, {...values, 'id': id});
    return id;
  }
}

void main() {
  test('unknown energy is different from no logs or measured zero', () {
    const unknown = {'grams': 50, 'kcal': null};
    const measuredZero = {'grams': 50, 'kcal': 0};
    expect(sumLoggedNutrient([], 'kcal').format('kcal'), 'No food logged');
    expect(sumLoggedNutrient([unknown], 'kcal').format('kcal'), 'Unknown');
    expect(sumLoggedNutrient([measuredZero], 'kcal').format('kcal'), '0 kcal');
    expect(
      sumLoggedNutrient([measuredZero, unknown], 'kcal').format('kcal'),
      '0 kcal (partial)',
    );
  });

  test('only valid, known values contribute to portion-weighted totals', () {
    final total = sumLoggedNutrient([
      {'grams': 50, 'kcal': 80},
      {'grams': 20, 'kcal': 150},
      {'grams': 100, 'kcal': -5},
      {'grams': 0, 'kcal': 900},
      {'grams': 100, 'kcal': double.nan},
    ], 'kcal');
    expect(total.known, 2);
    expect(total.format('kcal'), '70 kcal (partial)');
    expect(isOptionalNutrient('Food', 'kcal'), isTrue);
    expect(isOptionalNutrient('Food', 'grams'), isFalse);
    expect(isOptionalNutrient('Profile', 'protein'), isFalse);
  });
  testWidgets(
    'native food form stores missing amounts and hides remaining energy',
    (tester) async {
      final db = _FoodLogDatabase();
      await tester.pumpWidget(MaterialApp(home: Home(db, () {}, false)));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Food'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('LOG FOOD'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byType(TextFormField).at(0),
        'Unmeasured test entry',
      );
      await tester.enterText(find.byType(TextFormField).at(1), '50');
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      final saved = jsonDecode(db.rows.first['payload']! as String) as Map;
      expect(saved['grams'], 50);
      expect(saved['kcal'], isNull);
      expect(find.textContaining('Energy Unknown'), findsOneWidget);
      await tester.tap(find.text('Home'));
      await tester.pumpAndSettle();
      expect(find.text('Energy data incomplete'), findsOneWidget);
    },
  );
}
