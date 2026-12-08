import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:vital/main.dart';

Map<String, Object?> row(
  String kind,
  Map<String, Object?> data, {
  String day = '2024-02-29',
}) => {'kind': kind, 'day': day, 'data': data};

String backup(List<Object?> records) =>
    jsonEncode({'version': 1, 'records': records});

void main() {
  test('accepts an export with missing nutrients and multiple weigh-ins', () {
    final records = validateBackup(
      backup([
        row('Theme', {'dark': true}),
        row('Weight', {'kg': 73.4}),
        row('Weight', {'kg': 73.4}),
        row('Food', {'name': 'Meal entry', 'grams': 100, 'protein': 0}),
      ]),
    );
    expect(records, hasLength(4));
    expect(records.last.data['kcal'], isNull);
    expect(records.last.data['protein'], 0);
    expect(records[1].date, '2024-02-29');
  });

  test('rejects malformed records, invalid dates and duplicate singletons', () {
    final invalid = [
      [null],
      [
        row('Weight', {'kg': '73.4'}),
      ],
      [
        row('Weight', {'kg': 73.4}, day: '2025-02-29'),
      ],
      [
        row('Weight', {'kg': 73.4}, day: '2024-02-29T00:00:00'),
      ],
      [
        row('Catalog', {'name': []}),
      ],
      [
        row('Theme', {'dark': true}),
        row('Theme', {'dark': false}),
      ],
      [
        row('Theme', {'dark': 'true'}),
      ],
      [
        row('SavedExercise', {'name': ' '}),
      ],
      [
        row('Photo', {'bytes': '!!!'}),
      ],
      [
        row('Meditation', {'minutes': -1}),
      ],
      [row('Unknown', {})],
    ];
    for (final rows in invalid) {
      expect(
        () => validateBackup(backup(rows)),
        throwsA(isA<BackupFormatError>()),
      );
    }
  });

  test('rejects malformed JSON and unsupported versions', () {
    expect(() => validateBackup('{invalid'), throwsA(isA<BackupFormatError>()));
    expect(
      () => validateBackup('{"version":2,"records":[]}'),
      throwsA(isA<BackupFormatError>()),
    );
  });
}
