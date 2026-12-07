import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite/sqflite.dart';
import 'package:vital/main.dart';

class _ThemeTransaction extends Fake implements Transaction {
  Map<String, Object?>? written;

  @override
  Future<int> delete(
    String table, {
    String? where,
    List<Object?>? whereArgs,
  }) async {
    expect(table, 'entries');
    expect(whereArgs, ['Theme']);
    return 1;
  }

  @override
  Future<int> insert(
    String table,
    Map<String, Object?> values, {
    String? nullColumnHack,
    ConflictAlgorithm? conflictAlgorithm,
  }) async {
    expect(table, 'entries');
    written = Map.of(values);
    return 1;
  }
}

class _PendingDatabase extends Fake implements Database {
  final pending = Completer<void>();
  final writer = _ThemeTransaction();
  int writes = 0;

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
  }) async => [];

  @override
  Future<T> transaction<T>(
    Future<T> Function(Transaction) action, {
    bool? exclusive,
  }) async {
    writes++;
    final result = await action(writer);
    await pending.future;
    return result;
  }
}

void main() {
  testWidgets('theme announces the new state only after the database commits', (
    tester,
  ) async {
    final db = _PendingDatabase();
    await tester.pumpWidget(Vital(db));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Switch to dark theme'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.dark_mode));
    await tester.pump();
    expect(db.writes, 1);
    expect(jsonDecode(db.writer.written!['payload']! as String), {
      'dark': true,
    });
    expect(find.bySemanticsLabel('Switch to dark theme'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.dark_mode));
    await tester.pump();
    expect(db.writes, 1);
    db.pending.complete();
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Switch to light theme'), findsOneWidget);
  });
}
