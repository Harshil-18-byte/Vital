import 'nutrition_totals.dart';
import 'extras.dart';
import 'training.dart';
import 'package:file_picker/file_picker.dart';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:share_plus/share_plus.dart';

Future<void> main() async { WidgetsFlutterBinding.ensureInitialized(); final db=await openDatabase(p.join(await getDatabasesPath(),'vital.db'),version:1,onCreate:(d,v) async {await d.execute('CREATE TABLE entries(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, day TEXT NOT NULL, payload TEXT NOT NULL)');}); runApp(Vital(db)); }
String day(DateTime d)=>d.toLocal().toIso8601String().substring(0,10);
double n(dynamic v){final x=double.tryParse('$v');return x!=null&&x.isFinite?x:0;}
class Vital extends StatefulWidget { final Database db; const Vital(this.db,{super.key}); @override State<Vital> createState()=>_VitalState(); }
const burgundy=Color(0xff500D12), cream=Color(0xffF3E9D7), pink=Color(0xffF49FC0), lime=Color(0xffC1DB66), forest=Color(0xff00664E), orange=Color(0xffFFB13B), lavender=Color(0xffA08BC5);
ThemeData vitalTheme(bool dark){final ink=dark?cream:burgundy;final base=ThemeData(useMaterial3:true,colorScheme:ColorScheme.fromSeed(seedColor:burgundy,brightness:dark?Brightness.dark:Brightness.light).copyWith(primary:ink,onPrimary:dark?Colors.black:cream,surface:dark?const Color(0xff171313):cream,onSurface:ink),scaffoldBackgroundColor:dark?Colors.black:cream);return base.copyWith(textTheme:base.textTheme.apply(bodyColor:ink,displayColor:ink).copyWith(headlineMedium:TextStyle(fontSize:38,fontWeight:FontWeight.w900,letterSpacing:-1.8,height:1,color:ink),titleLarge:TextStyle(fontSize:23,fontWeight:FontWeight.w800,color:ink)),appBarTheme:AppBarTheme(backgroundColor:dark?Colors.black:cream,foregroundColor:ink,elevation:0,titleTextStyle:TextStyle(color:ink,fontSize:28,fontWeight:FontWeight.w900,letterSpacing:-2)),navigationBarTheme:NavigationBarThemeData(backgroundColor:dark?const Color(0xff171313):burgundy,indicatorColor:pink,iconTheme:WidgetStateProperty.resolveWith((states)=>IconThemeData(color:states.contains(WidgetState.selected)?burgundy:cream)),labelTextStyle:WidgetStatePropertyAll(TextStyle(color:cream,fontSize:11,fontWeight:FontWeight.w600))),inputDecorationTheme:InputDecorationTheme(filled:true,border:OutlineInputBorder(borderRadius:BorderRadius.circular(18),borderSide:BorderSide.none)),filledButtonTheme:FilledButtonThemeData(style:FilledButton.styleFrom(minimumSize:const Size(0,48),shape:const StadiumBorder())));}
class _VitalState extends State<Vital> {
  final messenger = GlobalKey<ScaffoldMessengerState>();
  bool dark = false;
  bool themeReady = false;
  bool writingTheme = false;

  @override
  void initState() {
    super.initState();
    loadTheme();
  }

  Future<void> loadTheme() async {
    try {
      final rows = await widget.db.query('entries', where: 'kind = ?',
          whereArgs: ['Theme'], orderBy: 'id DESC', limit: 1);
      if (!mounted) return;
      setState(() {
        dark = rows.isNotEmpty &&
            jsonDecode(rows.first['payload'] as String)['dark'] == true;
        themeReady = true;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => themeReady = true);
      messenger.currentState?.showSnackBar(
        const SnackBar(content: Text('Could not read the saved theme.')),
      );
    }
  }

  Future<void> toggle() async {
    if (!themeReady || writingTheme) return;
    writingTheme = true;
    final next = !dark;
    try {
      await widget.db.transaction((transaction) async {
        await transaction.delete('entries', where: 'kind = ?', whereArgs: ['Theme']);
        await transaction.insert('entries', {
          'kind': 'Theme', 'day': day(DateTime.now()),
          'payload': jsonEncode({'dark': next}),
        });
      });
      if (mounted) setState(() => dark = next);
    } catch (_) {
      messenger.currentState?.showSnackBar(
        const SnackBar(content: Text('Could not save the theme. Try again.')),
      );
    } finally {
      writingTheme = false;
    }
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'VITAL',
    theme: vitalTheme(false),
    darkTheme: vitalTheme(true),
    themeMode: dark ? ThemeMode.dark : ThemeMode.light,
    scaffoldMessengerKey: messenger,
    home: Home(widget.db, toggle, dark, themeReady: themeReady),
  );
}
class Field {final String key,label; final bool numeric; const Field(this.key,this.label,[this.numeric=true]);}
const specs=<String,List<Field>>{
'Food':[Field('name','Food / meal',false),Field('grams','Serving (g)'),Field('kcal','Calories per 100 g'),Field('protein','Protein per 100 g'),Field('carbs','Carbohydrate per 100 g'),Field('fat','Fat per 100 g'),Field('fiber','Fibre per 100 g'),Field('meal','Meal category',false),Field('barcode','Barcode (optional)',false)],
'Weight':[Field('kg','Weight (kg)')], 'Water':[Field('ml','Water (ml)')], 'Activity':[Field('name','Activity',false),Field('minutes','Minutes'),Field('steps','Steps'),Field('distance','Distance (km)')], 'Strength':[Field('name','Exercise',false),Field('sets','Sets'),Field('reps','Repetitions per set'),Field('seconds','Duration (seconds)'),Field('effort','Effort (1–10)')], 'Sleep':[Field('hours','Hours'),Field('quality','Quality (1–10)')], 'Wellness':[Field('mood','Mood (1–10)'),Field('stress','Stress (1–10)'),Field('energy','Energy (1–10)'),Field('meditation','Meditation minutes'),Field('soreness','Soreness (1–10)')], 'Journal':[Field('note','Journal entry',false)], 'Measurements':[Field('waist','Waist (cm)'),Field('chest','Chest (cm)'),Field('hips','Hips (cm)'),Field('arm','Arm (cm)'),Field('thigh','Thigh (cm)')], 'Habit':[Field('name','Completed habit',false)], 'Profile':[Field('name','Name',false),Field('diet','Dietary preferences',false),Field('age','Age'),Field('metabolic','BMR equation: 1 male / 0 female'),Field('height','Height (cm)'),Field('start','Starting weight (kg)'),Field('goal','Goal weight (kg)'),Field('activity','Activity multiplier (1.2–1.9)'),Field('aim','Goal: gain/loss/fat/muscle/maintenance/recomposition/strength/endurance',false),Field('equipment','Equipment: home/bands/dumbbells/gym/outdoor',false),Field('mode','Mode: normal/vacation/busy/illness/injury/recovery',false),Field('until','Pause until YYYY-MM-DD (blank = indefinite)',false),Field('review','Professional review needed: yes/no',false),Field('protein','Daily protein target (g)')], 'Recipe':[Field('name','Recipe name',false),Field('grams','Total cooked weight (g)'),Field('kcal','Total recipe calories'),Field('protein','Total protein (g)'),Field('carbs','Total carbs (g)'),Field('fat','Total fat (g)'),Field('fiber','Total fibre (g)')], 'Catalog':[Field('name','Food name',false),Field('kcal','Calories per 100 g'),Field('protein','Protein per 100 g'),Field('carbs','Carbs per 100 g'),Field('fat','Fat per 100 g'),Field('fiber','Fibre per 100 g'),Field('barcode','Barcode',false)]};
typedef BackupEntry = ({String kind, String date, Map<String, dynamic> data});

class BackupFormatError implements Exception {
  const BackupFormatError(this.message);
  final String message;
}

/// Validate an entire native backup before asking to replace local records.
List<BackupEntry> validateBackup(String contents) {
  final Object? root;
  try {
    root = jsonDecode(contents);
  } on FormatException {
    throw const BackupFormatError('The file is not valid JSON.');
  }
  if (root is! Map || root['version'] != 1 || root['records'] is! List) {
    throw const BackupFormatError('This is not a supported VITAL backup.');
  }
  final singletons = <String>{};
  final entries = <BackupEntry>[];
  for (final row in root['records'] as List) {
    if (row is! Map) throw const BackupFormatError('Invalid record.');
    final kind = row['kind'];
    final date = row['day'];
    final payload = row['data'];
    if (kind is! String || date is! String || payload is! Map) {
      throw const BackupFormatError('Invalid record.');
    }
    final parsed = RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(date)
        ? DateTime.tryParse(date) : null;
    if (parsed == null || parsed.toIso8601String().substring(0, 10) != date) {
      throw const BackupFormatError('A record contains an invalid date.');
    }
    if (['Profile', 'Theme'].contains(kind) && !singletons.add(kind)) {
      throw const BackupFormatError('The backup contains a duplicate profile or theme.');
    }
    final data = Map<String, dynamic>.from(payload);
    if (specs.containsKey(kind)) {
      for (final field in specs[kind]!) {
        final value = data[field.key];
        if (field.numeric) {
          if (value == null && isOptionalNutrient(kind, field.key)) continue;
          if (value is! num || !value.isFinite || value < 0) {
            throw const BackupFormatError('A record contains an invalid number.');
          }
        } else if (['name', 'note'].contains(field.key)
            ? value is! String || value.trim().isEmpty
            : value != null && value is! String) {
          throw const BackupFormatError('A record contains invalid text.');
        }
      }
    } else {
      switch (kind) {
        case 'Theme':
          if (data['dark'] is! bool) {
            throw const BackupFormatError('Invalid theme.');
          }
        case 'SavedExercise':
          final name = data['name'];
          if (name is! String || name.trim().isEmpty) {
            throw const BackupFormatError('Invalid saved exercise.');
          }
        case 'Meditation':
          final minutes = data['minutes'];
          if (minutes is! num || !minutes.isFinite || minutes < 0) {
            throw const BackupFormatError('Invalid meditation duration.');
          }
        case 'Photo':
          final bytes = data['bytes'];
          if (bytes is! String || bytes.isEmpty) {
            throw const BackupFormatError('Invalid progress photo.');
          }
          try {
            base64Decode(bytes);
          } on FormatException {
            throw const BackupFormatError('Invalid progress photo.');
          }
        default:
          throw const BackupFormatError('Unrecognized record type.');
      }
    }
    entries.add((kind: kind, date: date, data: data));
  }
  return entries;
}

class VitalWelcome extends StatelessWidget {
  const VitalWelcome({required this.onStart, super.key});

  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Feel strong.', style: Theme.of(context).textTheme.headlineMedium),
          const Text('Create your own profile and targets to begin.'),
          FilledButton(onPressed: onStart, child: const Text('GET STARTED')),
        ],
      ),
    ),
  );
}

class Home extends StatefulWidget {final Database db; final VoidCallback toggle; final bool dark; final bool themeReady; const Home(this.db,this.toggle,this.dark,{super.key,this.themeReady=true}); @override State<Home> createState()=>_HomeState();}
class _HomeState extends State<Home>{List<Map<String,dynamic>> rows=[]; int tab=0; DateTime selected=DateTime.now(); String query=''; bool loading=true; bool loadFailed=false;
@override void initState(){super.initState();load();}
Future<void> load() async {
  try {
    final stored = await widget.db.query('entries', orderBy: 'day DESC,id DESC');
    final decoded = stored.map((entry) => {
      ...(jsonDecode(entry['payload'] as String) as Map<String,dynamic>),
      ...entry,
    }).toList();
    if (mounted) setState(() {
      rows = decoded;
      loading = false;
      loadFailed = false;
    });
  } catch (_) {
    if (mounted) setState(() {
      loading = false;
      loadFailed = true;
    });
  }
} List<Map<String,dynamic>> kind(String k)=>rows.where((e)=>e['kind']==k).toList(); List<Map<String,dynamic>> today(String k)=>kind(k).where((e)=>e['day']==day(selected)).toList(); Map<String,dynamic> get profile=>kind('Profile').firstOrNull??{}; 
List<Map<String,dynamic>> get weightsThroughSelectedDay {
  final cutoff = day(selected);
  // load() returns newest dates first, breaking same-day ties by record ID.
  return kind('Weight').where((entry) {
    final recordedDay = entry['day'];
    return recordedDay is String &&
        recordedDay.compareTo(cutoff) <= 0 &&
        n(entry['kg']) > 0;
  }).toList();
}
double get weight => n(weightsThroughSelectedDay.firstOrNull?['kg'] ?? profile['start']);
 double sum(String k,String f)=>today(k).fold(0.0,(a,b)=>a+n(b[f])); NutrientTotal nutrient(String f)=>sumLoggedNutrient(today('Food'),f); Future<void> save(String k,Map<String,dynamic> data,{int? id}) async {final record={'kind':k,'day':k=='Profile'?day(DateTime.now()):day(selected),'payload':jsonEncode(data)};if(k=='Profile'){await widget.db.transaction((t) async {await t.delete('entries',where:'kind = ?',whereArgs:['Profile']);await t.insert('entries',record);});}else if(id==null){await widget.db.insert('entries',record);}else{await widget.db.update('entries',{'payload':record['payload']},where:'id = ?',whereArgs:[id]);}await load();}
Future<void> edit(String k,{Map<String,dynamic>? initial,bool existing=false}) async {final fields=specs[k]!;final values=<String,dynamic>{};final form=GlobalKey<FormState>();final result=await showDialog<Map<String,dynamic>>(context:context,builder:(ctx)=>AlertDialog(title:Text(k),content:SizedBox(width:420,child:Form(key:form,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:fields.map((f)=>Semantics(identifier:'vital-${k.toLowerCase()}-${f.key}',child:TextFormField(initialValue:'${initial?[f.key]??''}',onSaved:(value){final text=(value??'').trim();values[f.key]=f.numeric?(text.isEmpty&&isOptionalNutrient(k,f.key)?null:n(text)):text;},decoration:InputDecoration(labelText:f.label),keyboardType:f.numeric?const TextInputType.numberWithOptions(decimal:true):TextInputType.text,validator:(v){if(f.numeric){final input=(v??'').trim();if(input.isEmpty&&isOptionalNutrient(k,f.key))return null;final x=double.tryParse(input);if(x==null||!x.isFinite||x<0)return 'Enter a non-negative number';if(['kg','height','age','grams','start','goal','calories'].contains(f.key)&&x<=0)return 'Must be positive';if(['mood','stress','energy','quality','effort','soreness'].contains(f.key)&&x>10)return 'Maximum 10';if(['age','sets','reps','steps'].contains(f.key)&&x!=x.roundToDouble())return 'Enter a whole number';if(f.key=='height'&&(x<100||x>250))return 'Enter height in cm (100–250)';if(['kg','start','goal'].contains(f.key)&&(x<30||x>350))return 'Enter weight in kg (30–350)';if(f.key=='age'&&(x<18||x>100))return 'Adults only (18–100)';if(f.key=='activity'&&(x<1.2||x>1.9))return 'Enter 1.2–1.9';if(f.key=='metabolic'&&x!=0&&x!=1)return 'Enter 0 or 1';if(f.key=='hours'&&x>24)return 'Maximum 24';}else if(['name','note'].contains(f.key)&&(v??'').trim().isEmpty)return 'Required';return null;},))).toList())))),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Cancel')),FilledButton(onPressed:(){if(form.currentState!.validate()){form.currentState!.save();Navigator.pop(ctx,values);}},child:const Text('Save'))]));if(!mounted)return;if(result!=null){final entryId=existing&&initial!=null?initial['id'] as int?:null;await save(k,result,id:entryId);}}
Future<void> csvExport() async {final dir=await getTemporaryDirectory();final file=File(p.join(dir.path,'vital_records.csv'));String quote(Object? v)=>'"${(v??'').toString().replaceAll('"','""')}"';await file.writeAsString(['kind,day,payload',...rows.map((r)=>[r['kind'],r['day'],r['payload']].map(quote).join(','))].join('\r\n'));await Share.shareXFiles([XFile(file.path)]);}
Future<void> scan() async {final code=await Navigator.push<String>(context,MaterialPageRoute(builder:(_)=>const ScanPage()));if(code==null||!mounted)return;final found=kind('Catalog').where((e)=>e['barcode']==code).firstOrNull;if(found!=null){await edit('Food',initial:{...found,'grams':100});}else{await edit('Catalog',initial:{'barcode':code});}}
Future<void> photo() async {final x=await ImagePicker().pickImage(source:ImageSource.gallery);if(x==null)return;final dir=await getApplicationDocumentsDirectory();final file=await File(x.path).copy(p.join(dir.path,'progress_${DateTime.now().microsecondsSinceEpoch}${p.extension(x.path)}'));await save('Photo',{'path':file.path});}
Future<void> export() async {final dir=await getTemporaryDirectory();final file=File(p.join(dir.path,'vital_export.json'));await file.writeAsString(jsonEncode(rows));await Share.shareXFiles([XFile(file.path)],text:'VITAL private health export (photo paths only)');}
Future<void> backup() async {try {final records=await widget.db.query('entries');final out=<Map<String,dynamic>>[];for(final r in records){final data=jsonDecode(r['payload'] as String) as Map<String,dynamic>;if(r['kind']=='Photo'){final f=File(data['path'] as String);if(!await f.exists())throw StateError('A progress photo is missing');data['bytes']=base64Encode(await f.readAsBytes());data.remove('path');}out.add({'kind':r['kind'],'day':r['day'],'data':data});}final dir=await getTemporaryDirectory();final f=File(p.join(dir.path,'vital_backup.json'));await f.writeAsString(jsonEncode({'version':1,'records':out}));await Share.shareXFiles([XFile(f.path)],text:'Private unencrypted VITAL backup');}catch(e){notice('Backup failed: $e');}}
void notice(String text){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(text)));}
Future<void> restore() async {
  final created = <File>[];
  try {
    final pick = await FilePicker.platform.pickFiles(
      type: FileType.custom, allowedExtensions: ['json'],
    );
    if (pick == null) return;
    final path = pick.files.single.path;
    if (path == null) throw const BackupFormatError('File unavailable.');
    final file = File(path);
    if (await file.length() > 100 * 1024 * 1024) {
      throw const BackupFormatError('Backup exceeds 100 MB.');
    }
    final backup = validateBackup(await file.readAsString());
    if (!mounted) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Replace all records?'),
        content: Text('This backup contains ${backup.length} records. '
            'Restoring replaces your current records. Export a backup first.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Restore')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final records = <Map<String, Object?>>[];
    final directory = await getApplicationDocumentsDirectory();
    for (final entry in backup) {
      final data = Map<String, dynamic>.of(entry.data);
      if (entry.kind == 'Photo') {
        final bytes = base64Decode(data.remove('bytes') as String);
        final photo = File(p.join(directory.path,
            'restore_${DateTime.now().microsecondsSinceEpoch}_${created.length}.jpg'));
        created.add(photo);
        await photo.writeAsBytes(bytes, flush: true);
        data['path'] = photo.path;
      }
      records.add({'kind': entry.kind, 'day': entry.date, 'payload': jsonEncode(data)});
    }
    await widget.db.transaction((transaction) async {
      await transaction.delete('entries');
      for (final record in records) {
        await transaction.insert('entries', record);
      }
    });
    created.clear();
    await load();
    notice('Backup restored. Restart to apply saved theme.');
  } catch (error) {
    var cleanupFailed = false;
    for (final file in created) {
      try {
        if (await file.exists()) await file.delete();
      } on FileSystemException {
        cleanupFailed = true;
      }
    }
    notice(cleanupFailed
        ? 'Restore failed and a temporary photo could not be removed.'
        : error is BackupFormatError ? 'Restore failed: ${error.message}'
        : 'Restore failed. Your existing records were not replaced.');
  }
}
Widget pill(String label,Color color,{VoidCallback? action})=>ActionChip(backgroundColor:color,side:BorderSide.none,label:Text(label,style:const TextStyle(color:burgundy,fontWeight:FontWeight.w800)),onPressed:action);
Widget metric(String label,String value,{Color color=lime,VoidCallback? action})=>Material(color:color,borderRadius:BorderRadius.circular(24),child:InkWell(borderRadius:BorderRadius.circular(24),onTap:action,child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,mainAxisAlignment:MainAxisAlignment.center,children:[Text(label,style:const TextStyle(color:burgundy,fontWeight:FontWeight.w700)),const SizedBox(height:6),FittedBox(fit:BoxFit.scaleDown,child:Text(value,style:const TextStyle(color:burgundy,fontSize:29,fontWeight:FontWeight.w900,letterSpacing:-1)))]))));
Widget banner(String title,String subtitle,Color color,VoidCallback action,String button)=>Container(margin:const EdgeInsets.symmetric(vertical:12),padding:const EdgeInsets.all(20),decoration:BoxDecoration(color:color,borderRadius:BorderRadius.circular(28)),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(title,style:const TextStyle(color:burgundy,fontSize:34,fontWeight:FontWeight.w900,height:1,letterSpacing:-1.5)),const SizedBox(height:10),Text(subtitle,style:const TextStyle(color:burgundy,fontWeight:FontWeight.w600)),const SizedBox(height:16),SizedBox(width:double.infinity,child:FilledButton(style:FilledButton.styleFrom(backgroundColor:burgundy,foregroundColor:cream),onPressed:action,child:Text(button)))]));
Widget section(String k,{bool all=false})=>Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Row(children:[Expanded(child:Text(k,style:Theme.of(context).textTheme.titleLarge)),TextButton(onPressed:()=>edit(k),child:const Text('Add'))]),... (all?kind(k):today(k)).map((e)=>ListTile(title:Text('${e['name']??e['note']??e['day']}'),subtitle:Text(specs[k]!.where((f)=>!['name','note','barcode'].contains(f.key)).map((f)=>'${f.label}: ${e[f.key]}').join(' · ')),onTap:()=>edit(k,initial:e,existing:true),trailing:IconButton(icon:const Icon(Icons.delete_outline),onPressed:()=>remove(e))))]);
Future<void> remove(Map<String,dynamic> e) async {final yes=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Delete record?'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]));if(yes==true){if(e['kind']=='Photo'){final f=File(e['path']);if(await f.exists())await f.delete();}await widget.db.delete('entries',where:'id = ?',whereArgs:[e['id']]);await load();}}
Widget dashboard(){final h=n(profile['height'])/100;final bmr=10*weight+6.25*n(profile['height'])-5*n(profile['age'])+(n(profile['metabolic'])==1?5:-161);final aim=profile['aim']??'maintenance';final mode=profile['mode']??'normal';final until='${profile['until']??''}';final paused=mode!='normal'&&(until.isEmpty||until.compareTo(day(DateTime.now()))>=0);var blocked=n(profile['age'])<18||n(profile['age'])>100||h<1||h>2.5||weight<30||weight>350||n(profile['activity'])<1.2||n(profile['activity'])>1.9||profile['review']=='yes'||(weight/(h*h)<18.5&&!['gain','maintenance'].contains(aim))||(['loss','fat'].contains(aim)&&(weight/(h*h)<18.5||n(profile['goal'])/(h*h)<18.5));final maintenance=bmr*(n(profile['activity'])>=1.2?n(profile['activity']):1.2);final delta=paused||(['loss','fat'].contains(aim)&&weight<=n(profile['goal']))||(aim=='gain'&&weight>=n(profile['goal']))?0:aim=='gain'?300:aim=='muscle'?200:['loss','fat'].contains(aim)?-300:0;blocked=blocked||maintenance+delta<1500;final target=blocked?0.0:maintenance+delta;final consumed=nutrient('kcal');return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[const Text('YOUR DAILY RESET',style:TextStyle(fontWeight:FontWeight.w800,letterSpacing:2)),const SizedBox(height:8),Text('Feel strong.\nLive well.',style:Theme.of(context).textTheme.headlineMedium?.copyWith(fontSize:56)),Wrap(spacing:6,children:[pill('${profile['equipment']??'home'}'.toUpperCase(),pink,action:()=>setState(()=>tab=2)),pill('$aim'.toUpperCase(),lime,action:()=>setState(()=>tab=3)),pill('NUTRITION',orange,action:()=>setState(()=>tab=1))]),banner(paused||blocked?'Programme paused':'Today’s workout',paused||blocked?'Recovery or professional review':'Train at your own pace',lime,()=>setState(()=>tab=2),'START TRAINING'),Container(padding:const EdgeInsets.all(20),decoration:BoxDecoration(color:forest,borderRadius:BorderRadius.circular(28)),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[const Text('DAILY FUEL',style:TextStyle(color:cream,fontWeight:FontWeight.w800)),Text(blocked?'Review needed':consumed.incomplete?'Energy data incomplete':'${(target-consumed.value).round()} kcal',style:const TextStyle(color:cream,fontSize:40,fontWeight:FontWeight.w900)),Text(blocked?'No automatic target': '${consumed.format('kcal')} / ${target.round()} kcal target',style:const TextStyle(color:cream)),const SizedBox(height:12),if(!consumed.incomplete)LinearProgressIndicator(value:target>0?(consumed.value/target).clamp(0.0,1.0).toDouble():0,color:lime,backgroundColor:Colors.white24),TextButton(onPressed:()=>edit('Food'),child:const Text('LOG A MEAL',style:TextStyle(color:lime)))])),const SizedBox(height:20),Text('Daily goals',style:Theme.of(context).textTheme.titleLarge),GridView.count(crossAxisCount:2,shrinkWrap:true,physics:const NeverScrollableScrollPhysics(),crossAxisSpacing:10,mainAxisSpacing:10,childAspectRatio:1.15,children:[metric('Protein','${nutrient('protein').format('g')} / ${n(profile['protein']).round()} g goal',color:pink,action:()=>setState(()=>tab=1)),metric('Weight','${weight.toStringAsFixed(1)} kg',color:orange,action:()=>edit('Weight')),metric('Steps','${sum('Activity','steps').round()}',color:lime,action:()=>edit('Activity')),metric('Water','${sum('Water','ml').round()} ml',color:lavender,action:()=>edit('Water')),metric('Exercise','${(sum('Activity','minutes')+sum('Strength','seconds')/60).round()} min',color:pink,action:()=>setState(()=>tab=2)),metric('BMI / BMR','${(weight/(h*h)).toStringAsFixed(1)} / ${bmr.round()}',color:orange)]),section('Water'),section('Habit')]);}
Widget nutrition()=>Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('Fuel your\nbody.',style:Theme.of(context).textTheme.headlineMedium),banner('Eat well.','Track your portions and preferences',orange,()=>edit('Food'),'LOG FOOD'),Text('Energy ${nutrient('kcal').format('kcal')} · Protein ${nutrient('protein').format('g')} · Carbs ${nutrient('carbs').format('g')} · Fat ${nutrient('fat').format('g')} · Fibre ${nutrient('fiber').format('g')}'),section('Food'),FilledButton(onPressed:()=>Navigator.push(context,MaterialPageRoute(builder:(_)=>RecipeBuilder(catalog:kind('Catalog'),onSave:(data)=>save('Recipe',data)))),child:const Text('BUILD RECIPE FROM INGREDIENTS')),const Divider(),Text('Dietary preferences: ${profile['diet']??'Not specified'}'),TextField(decoration:const InputDecoration(labelText:'Search your food catalog'),onChanged:(v)=>setState(()=>query=v.toLowerCase())),Wrap(spacing:8,children:[OutlinedButton(onPressed:()=>edit('Catalog'),child:const Text('Add food label')),OutlinedButton(onPressed:scan,child:const Text('Scan barcode')),OutlinedButton(onPressed:()=>edit('Recipe'),child:const Text('Add recipe totals'))]),...kind('Catalog').where((e)=>'${e['name']}'.toLowerCase().contains(query)).map((e)=>ListTile(title:Text(e['name']),subtitle:Text('${e['kcal']} kcal / 100 g'),onTap:()=>edit('Food',initial:{...e,'grams':100}),trailing:IconButton(icon:const Icon(Icons.edit),onPressed:()=>edit('Catalog',initial:e,existing:true)))),...kind('Recipe').map((e)=>ListTile(title:Text(e['name']),subtitle:const Text('Log a serving'),onTap:()=>edit('Food',initial:{'name':e['name'],'grams':100,for(final f in ['kcal','protein','carbs','fat','fiber'])f:n(e['grams'])>0?n(e[f])*100/n(e['grams']):0}),trailing:IconButton(icon:const Icon(Icons.edit),onPressed:()=>edit('Recipe',initial:e,existing:true))))]);
Widget training()=>Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('Move with\npurpose.',style:Theme.of(context).textTheme.headlineMedium),TrainingLibrary(saved:kind('SavedExercise').map((e)=>e['name'].toString()).toSet(),onFavorite:(name) async {final old=kind('SavedExercise').where((e)=>e['name']==name).firstOrNull;if(old!=null){await widget.db.delete('entries',where:'id = ?',whereArgs:[old['id']]);await load();}else{await save('SavedExercise',{'name':name});}},onComplete:(name,reps,seconds)=>save('Strength',{'name':name,'sets':1,'reps':reps,'seconds':seconds,'effort':0})),section('Strength'),section('Activity')]);

Widget progress(){
final w = weightsThroughSelectedDay;
final selectedKey = day(selected);
final startKey = DateTime.utc(selected.year, selected.month, selected.day - 6)
    .toIso8601String().substring(0, 10);
final recent = w.where((entry) => (entry['day'] as String).compareTo(startKey) >= 0).toList();
final avg = recent.isEmpty ? null : recent.fold(0.0, (total, entry) => total + n(entry['kg'])) / recent.length;
final change = weight - n(profile['start']);
return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('Every step\ncounts.',style:Theme.of(context).textTheme.headlineMedium),banner('Your journey','${weight.toStringAsFixed(1)} kg → ${n(profile['goal']).round()} kg',pink,()=>edit('Weight'),'LOG WEIGHT'),metric('Change from start','${change > 0 ? '+' : ''}${change.toStringAsFixed(1)} kg'),Text('7-day logged average through $selectedKey: ${avg == null ? 'No records' : '${avg.toStringAsFixed(1)} kg'}'),if(w.length>1)SizedBox(height:160,child:CustomPaint(painter:Trend(w.reversed.map((e)=>n(e['kg'])).toList()),size:Size.infinite)),HealthInsights(weights:w,goal:n(profile['goal'])),section('Weight',all:true),section('Measurements',all:true),TextButton(onPressed:photo,child:const Text('Import private progress photo')),...kind('Photo').map((e)=>ListTile(leading:Image.file(File(e['path']),width:60,errorBuilder:(_,__,___)=>const Icon(Icons.broken_image)),title:Text(e['day']),trailing:IconButton(onPressed:()=>remove(e),icon:const Icon(Icons.delete_outline))))]);}
Widget wellness()=>Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('Mind over\nnoise.',style:Theme.of(context).textTheme.headlineMedium),banner('Check in.','Make time for rest and reflection.',lavender,()=>edit('Wellness'),'LOG WELLNESS'),FilledButton(onPressed:()=>Navigator.push(context,MaterialPageRoute(builder:(_)=>FocusPage(onSave:(minutes)=>save('Meditation',{'minutes':minutes})))),child:const Text('BREATHING & MEDITATION')),Text('Meditation today: ${sum('Meditation','minutes').toStringAsFixed(1)} min'),section('Sleep'),section('Wellness'),section('Journal'),const Text('Wellness scores are self-reported, not a diagnosis. Seek professional support for persistent distress.')]);
@override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('VITAL.'),actions:[Semantics(
  label: !widget.themeReady ? 'Loading saved theme'
      : widget.dark ? 'Switch to light theme' : 'Switch to dark theme',
  child: IconButton(
    onPressed: widget.themeReady ? widget.toggle : null,
    icon: Icon(widget.dark ? Icons.light_mode : Icons.dark_mode),
  ),
),PopupMenuButton<String>(onSelected:(v){if(v=='profile')edit('Profile',initial:profile);if(v=='export')export();if(v=='backup')backup();if(v=='restore')restore();if(v=='csv')csvExport();},itemBuilder:(_)=>const [PopupMenuItem(value:'profile',child:Text('Profile & targets')),PopupMenuItem(value:'export',child:Text('Export JSON')),PopupMenuItem(value:'csv',child:Text('Export CSV')),PopupMenuItem(value:'backup',child:Text('Full backup')),PopupMenuItem(value:'restore',child:Text('Restore backup'))])]),body:loading?const Center(child:CircularProgressIndicator()):loadFailed?Center(
  child:Padding(padding:const EdgeInsets.all(24),child:Column(mainAxisSize:MainAxisSize.min,children:[
    const Text('Could not read local VITAL records. Retry to reopen them.',textAlign:TextAlign.center),
    FilledButton(onPressed:(){
      setState(()=>loading=true);
      load();
    },child:const Text('Retry loading')),
  ])),
):profile.isEmpty?VitalWelcome(onStart: () => edit('Profile')):ListView(padding:const EdgeInsets.all(16),children:[TextButton(onPressed:()async{final d=await showDatePicker(context:context,initialDate:selected,firstDate:DateTime(2000),lastDate:DateTime.now());if(d!=null&&mounted)setState(()=>selected=d);},child:Text(day(selected))),[dashboard,nutrition,training,progress,wellness][tab]()]),bottomNavigationBar:NavigationBar(selectedIndex:tab,onDestinationSelected:(v)=>setState(()=>tab=v),destinations:[const NavigationDestination(icon:Icon(Icons.dashboard_outlined),label:'Home'),const NavigationDestination(icon:Icon(Icons.restaurant),label:'Food'),const NavigationDestination(icon:Icon(Icons.fitness_center),label:'Training'),Semantics(identifier:'vital-nav-progress',child:const NavigationDestination(icon:Icon(Icons.show_chart),label:'Progress')),const NavigationDestination(icon:Icon(Icons.self_improvement),label:'Wellness')]));}
class Trend extends CustomPainter{final List<double> values;Trend(this.values);@override void paint(Canvas c,Size s){final min=values.reduce((a,b)=>a<b?a:b);final max=values.reduce((a,b)=>a>b?a:b);final path=Path();for(var i=0;i<values.length;i++){final x=8+(s.width-16)*i/(values.length-1);final y=s.height-8-(s.height-16)*(values[i]-min)/(max==min?1:max-min);if(i==0){path.moveTo(x,y);}else{path.lineTo(x,y);}}c.drawPath(path,Paint()..color=const Color(0xff568c70)..strokeWidth=2..style=PaintingStyle.stroke);}@override bool shouldRepaint(Trend old)=>true;}
class ScanPage extends StatefulWidget{const ScanPage({super.key});@override State<ScanPage> createState()=>_ScanState();}class _ScanState extends State<ScanPage>{bool done=false;@override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Scan food barcode')),body:MobileScanner(onDetect:(capture){final code=capture.barcodes.firstOrNull?.rawValue;if(!done&&code!=null){done=true;Navigator.pop(context,code);}}));}
