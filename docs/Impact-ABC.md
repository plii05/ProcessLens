# 三组审核实验 · v2.9.1

[在线实验](https://processlens.lee00c-05.workers.dev/#impact-abc) · [上一版双组对照](Impact-timer.md) · [English](#english)

在仓库根目录运行 `npm run abc` 生成 `dist/ProcessLens-ABC-v2.9.1.html`，下载或复制到本机后直接用浏览器打开。无需网络、账号、API 或第三方依赖。常规构建会重建 dist，请把实验文件和报告保存在其他位置。实验只处理本地模拟审批，不修改真实工单。

## 操作

所有组采用同一规则。末项为审批通过、历时不超过 48 小时、活动无重复且包含财务复核，四项同时满足才归档。日期按月、日、时、分显示，所有时间均为同一年 UTC。上一轮未要求财务复核，比较时使用本轮 A 组。

| 组别 | 操作者可见信息 | 批量提交 |
|---|---|---|
| A 人工 | 活动与时间 | 每单独立选择 |
| B 信息辅助 | 原始日志及引擎计算的耗时、重复、末项、财务状态 | 每单独立选择 |
| C 自动建议 | 规则建议及异常原因，原始记录按需展开 | 默认选中合规单，允许改判。异常逐笔操作后才能统一确认 |

单笔直接点归档或复核。批量选择可修改，以确认提交为准。保持同一设备和窗口，题间可以休息。切出页面或中断会作废整轮，换用同一难度的新日志。结束后保存 processlens-abc.json 再关闭。刷新页面会清空进度。

## 实验设计

- 前 18 轮为单笔，每组六题，短时、临界前、正好 48 小时、超时、重复和未批准各一题。每六轮覆盖六类且三组各两题。随机初始组序后轮换题型。各题的日期分别抽取。
- 后 6 轮按批操作，每批 4 笔，每组 2 批。各组拥有相同的两类批次，第二轮组序与第一轮相反。每批均含 2 笔应复核单。批量日志更长，包含缺失财务复核的情况。批量与单笔结果分开计算。
- B、C 组用工作台的 mine 函数从事件序列计算特征，C 组按四条规则输出建议。标准答案由题型定义。规则和生成器刻意一致，实验未注入错误建议，无法测试操作者识别系统错误的能力。
- 从开始该轮到提交计时，含生成、呈现、展开、改选和确认。报告逐轮保留总毫秒数，批次不虚构逐笔时间。中断次数及废弃耗时单列，未完成时不导出答案。

## 如何解释

每种任务分别报告总耗时除以笔数、相对 A 组的节时比例、正确率、误归档和多余复核。负节时表示操作更慢。C 组另有改判数和原始日志展开记录。优先检查误归档，再解释速度。若误判变多，需检查返工成本和风险。每组仅 6 个单笔观察和 2 个批次，单次个人测试只用于可用性判断，不能证明生产收益、统计非劣效或跨人群提速。没有记录的实际收益不作为零处理。

## English

Run `npm run abc` and open the generated standalone HTML file in a browser. It uses the same approval engine as the [live experiment](https://processlens.lee00c-05.workers.dev/#impact-abc). Export the JSON before closing or reloading. The offline file is in Chinese. The workbench also offers English.

The three conditions are raw logs, calculated summaries and rule-based recommendations with human override. Archive only if Approved is final, at most 48 hours elapsed, no event repeats and Finance is present. In C batches the user can override preselected eligible items and must explicitly classify every exception. Submission never writes to an external system.

Each arm covers six matched single-case profiles followed by two matched batches of four longer logs. Time includes rendering and submission. Compare single and batch performance separately against the new A arm. This is a small synthetic usability check with deterministic rules, without intentionally incorrect suggestions. Timing gains cannot establish production savings.
