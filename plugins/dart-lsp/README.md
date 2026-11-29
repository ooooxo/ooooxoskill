# dart-lsp

给 Claude Code 接上 Dart 自带的语言服务（`dart language-server`）：改 `.dart` 文件后类型错误当场回给 agent，不用每轮跑完 `flutter analyze` 才看到。

需要：`dart` 在 PATH 上（Flutter SDK 自带）。
装法：只在要用的项目里按 local 范围开，别全局开（语言服务随会话起、随会话退，但占几百 MB 内存）：

```bash
claude plugin marketplace add ooooxo/ooooxoskill   # 一次
cd <flutter 项目> && claude plugin install dart-lsp@ooooxoskill --scope local
```
