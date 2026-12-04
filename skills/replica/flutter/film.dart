// 干什么：假时钟拍帧（replica；dc ADR 0001 第 18 条）——widget 测试里做一个动作，按和对照版规格账同一串毫秒逐格 pump，
//        每格存一张图、读出具名零件的位置与透明度，写成和 spec.sh 的 track.json 同形状的数值表，交给 fidelity.py diff 比。不开模拟器、不放慢。
// 怎么跑：拷进项目 test/film.dart；测试里 await film(t, '名', () => t.tap(…))；flutter test <那个测试>。产物在 build/film/<名>/：<毫秒>.png、end.png、track.json。
// 需要什么：flutter_test。测试字体把字画成方块（看位置与动法够用，看字形去模拟器截静态图）；着色器没验证。
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// 和 replica/spec.sh 的默认时刻串一样：前 320ms 每 40ms（弹簧冲过头的最高点在这段），之后疏一点
const kMarks = [0, 40, 80, 120, 160, 200, 240, 280, 320, 400, 480, 560, 640, 720];

/// 做 [act]，在 [marks] 各拍一格；再按 100ms 一步走满 [settle] 让链式的计时器、晚到的进场都跑完，拍 end。
/// 第 0 格 = 动作之后的第一帧（动画刚起步），和对照版「点下去那一刻」对齐。
/// [parts]：没 key、没字的零件（logo、装饰）按名字给个 Finder 一起记，例如 {'logo': find.byType(BzLogo)}。
Future<void> film(WidgetTester t, String name, Future<void> Function() act,
    {List<int> marks = kMarks, Duration settle = const Duration(seconds: 3), Map<String, Finder> parts = const {}}) async {
  final dir = Directory('build/film/$name')..createSync(recursive: true);
  final frames = <String, Object>{};
  await act();
  var at = 0;
  for (final m in marks) {
    await t.pump(Duration(milliseconds: m - at));
    at = m;
    frames['$m'] = probe(t, parts);
    await _shot(t, '${dir.path}/${m.toString().padLeft(4, '0')}.png');
  }
  for (var left = settle.inMilliseconds - at; left > 0; left -= 100) {
    await t.pump(const Duration(milliseconds: 100));
  }
  frames['end'] = probe(t, parts);
  await _shot(t, '${dir.path}/end.png');
  File('${dir.path}/track.json').writeAsStringSync(jsonEncode({'marks': marks, 'frames': frames}));
}

/// 此刻每个具名零件一行：[名, x, y, 宽, 高, 透明度]（逻辑像素、半像素取整；框是变换后的外接矩形，和浏览器 getBoundingClientRect 一个意思）。
/// 名 = ValueKey<String> 的值，或 Text 的字（去掉空白），或 [parts] 里给的名字；同名按树序加 ~2、~3。藏在 Offstage 里的不算。
List<List<Object>> probe(WidgetTester t, [Map<String, Finder> parts = const {}]) {
  final rows = <List<Object>>[], seen = <String, int>{};
  void add(String name, Element e) {
    final ro = e.renderObject;
    if (name.isEmpty || ro is! RenderBox || !ro.attached || !ro.hasSize) return;
    final o = _opacity(ro);
    if (o == null) return;
    final n = (seen[name] ?? 0) + 1;
    seen[name] = n;
    final c = [Offset.zero, ro.size.topRight(Offset.zero), ro.size.bottomLeft(Offset.zero), ro.size.bottomRight(Offset.zero)].map(ro.localToGlobal).toList();
    final xs = c.map((p) => p.dx), ys = c.map((p) => p.dy);
    final l = xs.reduce((a, b) => a < b ? a : b), r = xs.reduce((a, b) => a > b ? a : b);
    final tp = ys.reduce((a, b) => a < b ? a : b), bt = ys.reduce((a, b) => a > b ? a : b);
    rows.add([n > 1 ? '$name~$n' : name, _half(l), _half(tp), _half(r - l), _half(bt - tp), o]);
  }

  void visit(Element e) {
    final w = e.widget, k = w.key;
    final raw = k is ValueKey<String> ? k.value : w is Text ? (w.data ?? w.textSpan?.toPlainText()) : null;
    if (raw != null) add(raw.replaceAll(RegExp(r'\s+'), ''), e);
    e.visitChildren(visit);
  }

  t.binding.rootElement!.visitChildren(visit);
  parts.forEach((name, f) => f.evaluate().forEach((e) => add(name, e)));
  return rows;
}

double _half(double v) => (v * 2).round() / 2;

/// 往上乘一路的透明度；在收起的 Offstage 里 = null（不记）
double? _opacity(RenderObject ro) {
  var o = 1.0;
  for (RenderObject? r = ro; r != null; r = r.parent) {
    if (r is RenderOffstage && r.offstage) return null;
    if (r is RenderOpacity) o *= r.opacity;
    if (r is RenderAnimatedOpacity) o *= r.opacity.value;
  }
  return (o * 100).round() / 100;
}

/// 整屏存一张 PNG（物理像素）。截图要真异步，放进 runAsync；假时钟不动
Future<void> _shot(WidgetTester t, String path) => t.runAsync(() async {
      final img = await captureImage(t.binding.rootElement!);
      final png = await img.toByteData(format: ui.ImageByteFormat.png);
      img.dispose();
      File(path).writeAsBytesSync(png!.buffer.asUint8List());
    });
