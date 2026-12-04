// 干什么：动效时长只从动效模块取（replica；dc ADR 0001 第 18 条）——扫 lib/，kHome 之外每个文件裸写的 Duration(毫秒 / 秒 …) 个数要和 kLedger 一样：
//        多了 = 新写了裸时长，改用动效角色；少了 = 有人清掉了，把 kLedger 改小锁住（只许减少）。和动效无关的（重连、轮询、几秒后收起通知）也记在名单里。
// 怎么跑：拷进项目 test/；第一次 kLedger 留空跑一遍，照失败信息打印的名单填上。之后 flutter test test/bare_duration_test.dart
// 需要什么：只读 lib/。
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// 动效模块：时长、曲线只该写在这里
const kHome = {'lib/ui/motion.dart', 'lib/ui/tokens.dart'};

/// 现有的裸时长（文件 → 个数），只许减少
const kLedger = <String, int>{};

void main() {
  test('动效模块之外的裸时长只许减少', () {
    final re = RegExp(r'Duration\(\s*(milliseconds|seconds|microseconds|minutes)\s*:');
    final now = <String, int>{
      for (final f in Directory('lib').listSync(recursive: true).whereType<File>())
        if (f.path.endsWith('.dart') && !kHome.contains(f.path)) f.path: re.allMatches(f.readAsStringSync()).length,
    }..removeWhere((_, n) => n == 0);
    final more = {for (final e in now.entries) if (e.value > (kLedger[e.key] ?? 0)) e.key: '${kLedger[e.key] ?? 0} → ${e.value}'};
    final less = {for (final e in kLedger.entries) if ((now[e.key] ?? 0) < e.value) e.key: '${e.value} → ${now[e.key] ?? 0}'};
    final paste = 'const kLedger = <String, int>{\n${(now.keys.toList()..sort()).map((k) => "  '$k': ${now[k]},").join('\n')}\n};';
    expect(more, isEmpty, reason: '新的裸时长：改用 ${kHome.join(' / ')} 里的角色。真和动效无关，就记进 kLedger：\n$paste');
    expect(less, isEmpty, reason: '裸时长少了，把 kLedger 改小锁住：\n$paste');
  });
}
