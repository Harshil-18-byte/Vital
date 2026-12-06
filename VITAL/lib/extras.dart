
import 'dart:async';
import 'package:flutter/material.dart';

double number(Object? x) => double.tryParse('$x') ?? 0;
class RecipeBuilder extends StatefulWidget {
 final List<Map<String,dynamic>> catalog;
 final Future<void> Function(Map<String,dynamic>) onSave;
 const RecipeBuilder({super.key,required this.catalog,required this.onSave});
 @override State<RecipeBuilder> createState()=>_RecipeBuilderState();
}
class _RecipeBuilderState extends State<RecipeBuilder>{
 final name=TextEditingController(), cookedWeight=TextEditingController();
 final amounts=<int,double>{};
 bool busy=false;
 static const nutrients=['kcal','protein','carbs','fat','fiber'];
 Map<String,double> get totals=>{for(final k in nutrients) k:amounts.entries.fold<double>(0,(a,e)=>a+number(widget.catalog[e.key][k])*e.value/100)};
 @override void dispose(){name.dispose();cookedWeight.dispose();super.dispose();}
 @override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Build your recipe')),body:ListView(padding:const EdgeInsets.all(20),children:[
 TextField(controller:name,decoration:const InputDecoration(labelText:'Recipe name')),
 TextField(controller:cookedWeight,keyboardType:TextInputType.number,decoration:const InputDecoration(labelText:'Final cooked weight (g)')),
 if(widget.catalog.isEmpty)const Text('Add ingredients to your personal food catalogue first.'),
 ...widget.catalog.asMap().entries.map((e)=>TextFormField(key:ValueKey(e.key),keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:InputDecoration(labelText:"${e.value['name']} (g)"),onChanged:(v)=>setState((){final x=number(v);amounts[e.key]=x.isFinite&&x>0?x:0;}))),
 ...totals.entries.map((e)=>Text('${e.key}: ${e.value.toStringAsFixed(1)}')),
 FilledButton(onPressed:busy?null:()async{final g=number(cookedWeight.text);if(name.text.trim().isEmpty||!g.isFinite||g<=0||!amounts.values.any((v)=>v>0)){ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Enter a name, ingredients and cooked weight.')));return;}setState(()=>busy=true);try{await widget.onSave({'name':name.text.trim(),'grams':g,...totals});if(mounted)Navigator.pop(context);}catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('Save failed: $e')));}finally{if(mounted)setState(()=>busy=false);}},child:const Text('SAVE RECIPE'))
 ]));
}
class FocusPage extends StatefulWidget{
 final Future<void> Function(double) onSave;
 const FocusPage({super.key,required this.onSave});
 @override State<FocusPage> createState()=>_FocusState();
}
class _FocusState extends State<FocusPage>{
 Timer? timer; final watch=Stopwatch(); int seconds=0; bool busy=false;
 @override void dispose(){timer?.cancel();watch.stop();super.dispose();}
 void toggle(){if(watch.isRunning){watch.stop();timer?.cancel();}else{watch.start();timer=Timer.periodic(const Duration(milliseconds:250),(_){if(mounted)setState(()=>seconds=watch.elapsed.inSeconds);});}setState((){});}
 @override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Take a moment')),body:Center(child:Padding(padding:const EdgeInsets.all(24),child:Column(mainAxisSize:MainAxisSize.min,children:[
 Text(seconds%10<4?'Breathe in gently':'Breathe out gently',style:Theme.of(context).textTheme.headlineMedium,textAlign:TextAlign.center),
 const SizedBox(height:24),Text('${seconds~/60}:${(seconds%60).toString().padLeft(2,'0')}',style:Theme.of(context).textTheme.displayLarge),
 const Text('Breathe comfortably. Stop if you feel dizzy.'),
 FilledButton(onPressed:busy?null:toggle,child:Text(watch.isRunning?'PAUSE':'START')),
 OutlinedButton(onPressed:seconds==0||busy?null:()async{watch.stop();timer?.cancel();setState(()=>busy=true);try{await widget.onSave(watch.elapsed.inMilliseconds/60000);if(mounted)Navigator.pop(context);}catch(e){if(mounted){setState(()=>busy=false);ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('Save failed: $e')));}}},child:const Text('SAVE SESSION'))
 ]))));
}
class HealthInsights extends StatelessWidget{
 final List<Map<String,dynamic>> weights;final double goal;
 const HealthInsights({super.key,required this.weights,required this.goal});
 @override Widget build(BuildContext context){
 final daily=<String,List<double>>{};
 for(final r in weights){final x=number(r['kg']);if(x.isFinite&&x>0)daily.putIfAbsent('${r['day']}',()=>[]).add(x);}
 final days=daily.keys.toList()..sort();
 double avg(String d)=>daily[d]!.reduce((a,b)=>a+b)/daily[d]!.length;
 String message='Log weight consistently for at least four weeks to see a trend.';
 if(days.length>=8){final last=DateTime.tryParse(days.last);final first=DateTime.tryParse(days.first);if(last!=null&&first!=null&&last.difference(first).inDays>=28){final recent=days.where((d)=>last.difference(DateTime.parse(d)).inDays<=6).toList();final prior=days.where((d){final gap=last.difference(DateTime.parse(d)).inDays;return gap>=21&&gap<=27;}).toList();if(recent.length>=3&&prior.length>=3){final a=recent.map(avg).reduce((a,b)=>a+b)/recent.length;final b=prior.map(avg).reduce((a,b)=>a+b)/prior.length;final rate=(b-a)/3;message='Estimated trend: ${rate.toStringAsFixed(2)} kg lost per week. ';if(rate>0.8){message+='Consider reviewing intake and recovery; avoid aggressive restriction.';}else if(rate<0.15){message+='Review consistency and measurement fluctuations before changing intake.';}else if(a>goal){message+='At this observed rate, roughly ${((a-goal)/rate).ceil()} weeks to goal, if the rate persists.';}else{message+='Goal reached; focus on maintenance.';}}}}
 return Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('Weight trend insights',style:Theme.of(context).textTheme.titleLarge),Text(message),const Text('Estimates are not medical advice or automatic calorie prescriptions.')])));}
}
