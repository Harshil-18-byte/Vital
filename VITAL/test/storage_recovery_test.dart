import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite/sqflite.dart';
import 'package:vital/main.dart';

class _UnreadableOnce extends Fake implements Database {
  int attempts = 0;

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
    if (++attempts == 1) throw StateError('Test storage read failure');
    return [];
  }
}

void main() {
  testWidgets(
    'a failed storage read has a retry and never looks like onboarding',
    (tester) async {
      final database = _UnreadableOnce();
      await tester.pumpWidget(MaterialApp(home: Home(database, () {}, false)));
      await tester.pumpAndSettle();
      expect(find.text('GET STARTED'), findsNothing);
      expect(
        find.textContaining('Could not read local VITAL records'),
        findsOneWidget,
      );
      await tester.tap(find.text('Retry loading'));
      await tester.pumpAndSettle();
      expect(database.attempts, 2);
      expect(find.text('GET STARTED'), findsOneWidget);
    },
  );
}
