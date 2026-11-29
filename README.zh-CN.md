# 可证伪世界模型（FWM）

**一个能被证明错了的世界模型。**

大多数「世界模型」要么是不可解释的习得式模拟器，要么是一次性的静态报告。FWM 是一套很小的事件驱动方法：维护一个**具名**的世界状态，让证据更新它，让过时信号衰减，并给自己的预测打分。

它不是万能模型，而是一种让模型**可审计**的纪律。

## 五条承诺

1. **具名状态**：状态是一张短表——变量、单位、区间、证据等级，不是隐向量。
2. **挂不上就拒绝**：每条事件必须通过一条明确的传导路径改变至少一个具名变量；挂不上就标为 `rejected` 并写明理由，而不是留在账本里当装饰。
3. **衰减**：每条事件带半衰期，影响按 `0.5^(effective_age / half_life)` 衰减；带滞后的路径在生效前标为 `pending`，不会提前染色。
4. **没有反证就没有结论**：每条事件、每个预测都要写清「什么观测能证明它错了」。
5. **打分并修订**：预测到期就打分（Brier、对数损失、区间分数）；修订记录改了什么、为什么改、用什么规则防止再犯。

## 三层、两环

- **周环**：采集 → 挂载或拒绝 → 重算压力 → 检查阈值。
- **季环**：预测到期 → 打分 → 审计 → 写修订 → 把教训升级成校验规则。

## 快速开始

需要 Node.js 18+，无第三方依赖。

```bash
git clone https://github.com/hongyuetianxiang/falsifiable-world-model.git
cd falsifiable-world-model
node tools/fwm.mjs demo
node tools/fwm.mjs validate --data examples
node tools/fwm.mjs decay    --data examples --as-of 2026-11-29
node tools/fwm.mjs score    --data examples
```

建自己的模型：

```bash
node tools/fwm.mjs init my-model
node tools/fwm.mjs validate --data my-model
```

`init` 会把五个数据文件复制到新目录；目标非空时默认拒绝，只有加 `--force` 才覆盖。

示例模型在 2026-11-29 的关键结果：

- 9 个变量（1 个闸门变量、1 个待核实），6 条事件（5 条生效、1 条拒绝），9 个预测（6 个已解析、2 个开放、1 个作废）。
- 变量 T1 净压力 `-0.253`，事件 `EV-20260710-003` 压力 `-0.174`；7 条带滞后的路径处于 `pending`。
- Brier `n=5`，均值 `0.108`，bootstrap 95% CI `[0.070, 0.146]`；对数损失均值 `0.392`，CI `[0.303, 0.480]`；ECE `0.320`（`n<20`，仅作参考）。

## 目录

| 路径 | 内容 |
|---|---|
| `docs/methodology.md` | 完整方法：数据模型、写入闸门、滞后与衰减、打分、质量闸门、失败模式 |
| `docs/spec.md` | 数据契约：必填字段、枚举、不变量、兼容规则 |
| `docs/api.md` | CLI 参考与零依赖 JavaScript API |
| `docs/quickstart.md` | 30 分钟建一个自己的模型 |
| `docs/scoring.md` | Brier、对数损失、区间分数、校准、bootstrap 区间、技巧分 |
| `docs/landscape.md` | 2026-11-29 的开源同类项目调查与 FWM 的位置 |
| `docs/faq.md` | 半衰期、定性事件、拒绝事件、LLM 使用、隐私 |
| `schema/` | state / event / prediction / revision / structure 的 JSON Schema |
| `examples/` | 合成示例：电网容量 × 算力供给 |
| `tools/fwm.mjs` | CLI：`init`、`validate`、`decay`、`score`、`demo` |
| `tools/lib.mjs` | 零依赖的校验与打分实现 |
| `types/index.d.ts` | TypeScript 类型声明 |
| `tests/run.mjs` | 自测：`node tests/run.mjs`（41 个用例） |

## v0.2.0 改了什么

- **拒绝事件**：挂不上的事件可记为 `status: "rejected"`，必须写 `rejectionReason`，且不得带路径；它留在账本里可审计，但不贡献压力。
- **滞后不等于提前生效**：`lagDays` 大于事件年龄的路径标为 `pending`，带 `daysUntilActive`，生效前压力为零。
- **`±` 不再默默算零**：符号 `±` 单独标为 `undetermined`，与生效路径分开报告。
- **打分带不确定性**：二元预测新增对数损失；均值、技巧分、区间覆盖率给出确定性 bootstrap 置信区间；校准分箱给出 Wilson 区间；已解析概率预测少于 20 条时，ECE 和分箱校准标为「仅供参考」。
- **输入更严格**：校验日历日期（`2026-02-31` 会被拒绝），允许的字段接受月和季度时间戳，拒绝原型污染键，弹性系数限制在 `[0, 2]`。
- **真正的 CLI**：新增 `init`、`--json`；用法错误退出码 2，数据错误退出码 1。

## 它不是什么

- 不是习得式世界模型（JEPA、视频世界模型、隐空间模拟器）。
- 不是综合评估模型（IAM）：借用其「显式状态」的纪律，不借用其方程。
- 不是预测市场：它不聚合人群，只让一个模型对自己的记录负责。
- 不是真理机器：打分过的模型也会错，重点是**错了能被抓住**。

## 状态与许可

v0.2.0。方法提取自作者的私有研究系统 **Liquid World Model（LWM）**，已做通用化并移除个人数据；示例数据全部为合成数据。v1.0 前数据结构仍可能变化，兼容规则见 `docs/spec.md`。MIT 许可。

贡献前请读 [CONTRIBUTING.md](CONTRIBUTING.md)、[SECURITY.md](SECURITY.md) 和 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)，并先跑 `node tests/run.mjs`。
