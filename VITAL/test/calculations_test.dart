import 'package:flutter_test/flutter_test.dart';
import 'package:vital/main.dart';
void main(){test('numeric parsing rejects nonfinite values',(){expect(n('NaN'),0);expect(n('Infinity'),0);expect(n('12.5'),12.5);});test('date key',(){expect(day(DateTime(2026,12,6)), '2026-12-06');});}
