# 复刻到 Flutter

先读 PRINCIPLES.md 弄懂语法，这里只讲在 Flutter 里怎么落。

## 一、动效语法落成一个模块，全 App 只从这里取

把量出来的语法（PRINCIPLES.md §二）写成一个文件，角色有名字，别处不写数字：

```dart
// motion.dart（不周办公 lib/ui/motion.dart + tokens.dart 是现成的样子）
const kT1 = Duration(milliseconds: 240), kT2 = Duration(milliseconds: 420), kT3 = Duration(milliseconds: 640);
const kEaseOut = Cubic(.23, 1, .32, 1);      // 显：透明度、模糊、颜色
const kSpring = Cubic(.34, 1.32, .64, 1);    // 移：小零件的位置、大小（CSS 的 bezier 原样抄，Flutter 的 Cubic 认 y > 1）
final kEnterAfter = kT1 * .45;               // 进场晚一拍
const kStagger = Duration(milliseconds: 25); // 一排东西错开
```

再做几个**按角色拼好的件**，页面只用件：
- `Show(shown:)`：显（透明度 + 模糊，t2 缓出）+ 移（位移缩放，t3 弹簧）各走各的；进场等 `delay`、退场不等；退场原路倒放。
- `Layer(at: on / past / next)`：换场层，前进往上退、后退原路下来，不弹，进场晚一拍。
- `SlideUp` / `Scrim` / `Press` …：抽屉、遮罩、按下各一个，全 App 共用。

新需求先在这几个件里找；找不到再按语法加一个件，不在页面里现写 `AnimatedContainer(duration: …)`。

## 二、翻译表：CSS → Flutter

| 对照版里 | Flutter 里 |
|---|---|
| 点了就切 class，过渡当场开始 | 状态在 `onTap` 里当场改。`PageView.onPageChanged` 过半才报：点顶栏换屏要先自己改状态、滑动途中中间页的回调忽略 |
| 每个属性自己的时长、曲线 | 一组属性一条动画（`TweenAnimationBuilder` 套 `TweenAnimationBuilder`，或一个 controller 配几条 `CurvedAnimation`）；别塞进一个 `AnimatedContainer` |
| 过渡中途再切 = 从当前值转向 | `TweenAnimationBuilder`、`AnimationController.animateTo` 都从当前值走；`AnimatedSwitcher` 不是（它是新旧两份交叉），只给真的「换了一个东西」用 |
| 同一个元素在两个状态间移动 | 同一个 widget（同一个 key）在原地插值位置大小；跨页面就用一个浮层自己算起止矩形（`Hero` 的曲线、时长不由你，慎用） |
| `max-width: 0 → N` + `overflow: hidden` | `ConstrainedBox(maxWidth: N * t)` + 单行裁剪的 `Text`；不要 `AnimatedSize` + 换子件 |
| `filter: blur(Npx)` | `ImageFiltered`，sigma = N（逻辑像素）；一直留在树里只开关 `enabled` |
| 出现的东西（弹层、抽屉、新页、进场） | **出现类的件从「藏着」起步**：`TweenAnimationBuilder(tween: Tween(begin: 藏着, end: shown ? 1 : 0))`。隐式动画（`TweenAnimationBuilder`、`Animated*`）头一回建出来停在终点，打开那一刻才挂进树的东西（点开的页、拉出的抽屉、滑到才建的那屏）头一回就没进场。在件里管，别在调用处「先藏着插、下一帧再开」地补；状态切换类（选中、展开、飞走）照旧建出来就在当前态 |
| 某状态才有的透明、模糊（`:not(.on)` 的屏糊、半透明） | 状态放在常驻的父级；滑到才建的子件（PageView、ListView 的项）自己记的动画一建出来就是终点（同上一条） |
| 退场：旧的原地留着播完再摘 | 旧节点留着，听动画结束（`AnimationStatus.dismissed` / `onEnd`）再摘；不先摘再塞 |
| 弹簧冲过头算到宽度、内边距、透明度上 | 宽度内边距 `max(0, …)`；透明度永远不走弹簧（PRINCIPLES §一） |
| `transition-delay` 只写在 `.on` 上 | 进场 `Interval(d / (d + T), 1)`，退场不等；或进出分两条 |
| `@keyframes` 多帧（弹一下、点头、抖一下） | `TweenSequence`，每段的权重 = 关键帧之间的百分比，段内曲线照抄 |
| flex 挤了静默缩 | Flutter 报 RenderFlex 溢出：算余量，挤的时候 `FittedBox(scaleDown)` 或裁剪 |
| `:active` 按下 | 共用的 `Press`，缩放、时长照对照版 `.press` |
| 无限循环的待机动画 | 周期、幅度照搬，相位不比 |

## 三、先后放在时间轴上，不放在计时器上

一次变化里的先后（进场晚一拍、错开、接力、播完再摘）：
- **首选**：一个 `AnimationController` 管整段，各零件用 `Interval(开始 / 总长, 结束 / 总长)` 取自己那一截。整段能一起放慢、能从当前值打断、和帧同步。
- **要等一段再做事**（播完再摘、飞走后再提交）：等动画本身（`await controller.forward()`、`onEnd`），或者用跟着放慢走的等待：
  ```dart
  /// 跟着 timeDilation 一起慢的等待：放慢拍胶片时，计时器排的先后和动画对得上
  Future<void> beat(Duration d) => Future.delayed(d * timeDilation);
  ```
  裸的 `Future.delayed` / `Timer` 只留给和动效无关的事（重连、轮询、几秒后收起通知）。

## 四、拍实装侧胶片：`flutter test` 假时钟，不开模拟器

动法验收在 widget 测试里做：假时钟按毫秒 `pump`，每格是确定的（两次跑逐字节相同），`Future.delayed` / `Timer` 也跟着假时钟走，不用 `timeDilation`。
一个交互从点下去到出表几秒（不周办公登录第一步：拍 14 格 + 停稳、出差异表共 3.9 秒；模拟器上一轮是分钟级）。

1. 拷两个件进项目 `test/`（模板在本技能 `flutter/`）：
   - `film.dart`：`await film(t, '名', () => t.tap(…), parts: {'logo': find.byType(BzLogo)})`。在 `kMarks`（和 spec.sh 默认时刻串一样）各拍一格、走满 3 秒拍 `end`；
     每格读出具名零件（`ValueKey<String>` 的值、`Text` 的字、`parts` 里给名字的）的外接框和一路乘上来的透明度。产物在 `build/film/<名>/`：`<毫秒>.png`、`end.png`、`track.json`。
   - `bare_duration_test.dart`：动效模块之外的裸 `Duration(…)` 记名单、只许减少（第一次名单留空跑，照失败信息填）。
2. 测试照 `test/login_film_test.dart` 写：设好逻辑尺寸（`t.view.physicalSize = Size(390 * 3, 844 * 3)`、`devicePixelRatio = 3`，和对照版格子一样大）、
   `MaterialApp(debugShowCheckedModeBanner: false, home: 页面)`、先按 100ms 一步走完首屏入场，再 `film`。不连后端：数据在测试里 mock，形状照对照版样本。
3. 比数：
   ```bash
   python3 ~/.claude/skills/replica/fidelity.py diff <规格目录>/<交互>/track.json build/film/<名>/track.json [--map 对照版名=实装名,…]
   ```
   比的是每个零件**离自己终点**的位移、缩放、透明度（静态版面差不算进来），给最大差在哪一毫秒、两边谁先过半；过线的逐毫秒列出来。
   两边同名的自动配对；名字不一样（对照版的 `svg.lg` 对实装的 `logo`、文案改过的气泡）用 `--map` 配，配错的同名写成 `名=` 丢掉。末尾列出对照版里在动、还没配上的零件。
4. 看图：`build/film/<名>/` 的帧照样能用 `fidelity.py compare … --map 交互id=<名>` 并排（帧名是 `<名>/<毫秒>.png`）。

局限：测试字体把字画成方块——位置、动法、模糊、透明都对，**字形与静态长相**每个状态在模拟器上截一张静态图看；片段着色器（`FragmentProgram`）没验证。
模拟器的 `integration_test` 只留给：静态长相、真后端串起来的流程、性能。
