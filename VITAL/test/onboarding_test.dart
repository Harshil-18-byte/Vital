import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vital/main.dart';

void main() {
  testWidgets('first-run screen starts profile setup', (tester) async {
    var started = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: VitalWelcome(onStart: () => started++)),
      ),
    );

    expect(find.text('Feel strong.'), findsOneWidget);
    expect(find.text('Create your own profile and targets to begin.'),
        findsOneWidget);
    expect(started, 0);
    await tester.tap(find.widgetWithText(FilledButton, 'GET STARTED'));
    await tester.pump();
    expect(started, 1);
  });
}
