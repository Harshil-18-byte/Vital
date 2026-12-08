const trackedFoodNutrients = {'kcal', 'protein', 'carbs', 'fat', 'fiber'};

bool isOptionalNutrient(String kind, String field) =>
    kind == 'Food' && trackedFoodNutrients.contains(field);

class NutrientTotal {
  const NutrientTotal(this.entries, this.known, this.value);

  final int entries;
  final int known;
  final double value;

  bool get incomplete => known < entries;

  String format(String unit, {int digits = 0}) {
    if (entries == 0) return 'No food logged';
    if (known == 0) return 'Unknown';
    return '${value.toStringAsFixed(digits)} $unit${incomplete ? ' (partial)' : ''}';
  }
}

NutrientTotal sumLoggedNutrient(
  Iterable<Map<String, dynamic>> entries,
  String nutrient,
) {
  var count = 0;
  var known = 0;
  var total = 0.0;
  for (final row in entries) {
    count++;
    final grams = row['grams'];
    final amount = row[nutrient];
    if (grams is! num ||
        !grams.isFinite ||
        grams <= 0 ||
        amount is! num ||
        !amount.isFinite ||
        amount < 0) {
      continue;
    }
    final contribution = amount * (grams / 100);
    if (!contribution.isFinite || !(total + contribution).isFinite) continue;
    known++;
    total += contribution;
  }
  return NutrientTotal(count, known, total);
}
