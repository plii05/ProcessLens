# 同一人的审批计时对照 / Timed approval review

在工作台的计时面板先读规则，再点「开始 12 题计时」。每题仅需选择「可归档」或「需复核」。在两题之间休息，全部完成后再导出 JSON。刷新、切换工作区或确认清除本轮都会丢弃本地计时记录。

**能回答的问题**是这位操作者在本轮模拟审批中，使用 ProcessLens 的摘要后，判断速度和错误类型如何变化。训练效应、题目顺序、设备和分心都会影响结果。六对题只来自同一轮操作，不能视作六位独立用户，不能据此推算企业节省的工资或已实现的净收益。

## 任务与判定

- 人工组读取六行活动及时间。辅助组看到同样格式的日志，另有 ProcessLens 流程引擎从这些行计算的历时、重复标记和最后一项活动。两组都由操作者判断。
- 最后一步是审批通过、首尾间隔不超过 48 小时、无重复活动，三项都满足才可归档。时间均按 UTC 生成，界面展示月、日、时、分。
- 两组各有六类题各一题。明显未超时、接近上限和刚好 48 小时可以归档。刚超时、重复核对资料和等待补件需要复核。生成器按情形预设答案，独立于系统摘要。全部提交后才展示逐题对照。
- 随机打乱题型和方式。前后六题各含三道人工、三道辅助，同一题型在两半中各出现一次，审核方式相反，两道匹配题不相邻。两种方式的平均题序相同。每份日志的起始日期在本轮内唯一。
- 每题渲染完成后用浏览器的 `performance.now()` 开始计时，提交时停止。题间休息不计时。手动中断、打开帮助、导出报告、切换语言、切出标签页、窗口失焦或离开面板会作废当前尝试，下一题仍用该方式和题型，换一份日志。请尽量减少中断，频繁跳题可能改变观察结果。

## 读数与复核

全部完成前只报告进度和中断，结果为空。完成后 JSON 中的 `observations` 保留逐题日志、顺序、方式、题型、选择、标准答案、正误及毫秒数。可按规则自行重算。没有身份验证或防篡改机制。计时仅在浏览器内存中进行，不依赖外部数据或模型服务。

| 指标 | 计算及解释 |
| --- | --- |
| 每题节省 | 人工平均耗时减辅助平均耗时，包括答错的题目。负值表示辅助更慢 |
| 相对节时率 | 每题节省除以人工平均耗时 |
| 正确率变化 | 辅助正确率减人工正确率，页面显示百分点 |
| 误归档、额外复核 | 分开计数。若辅助正确率下降或误归档增加，优先检查逐题记录 |
| 辅助更快的题对数 | 同题型的两次有效作答中，辅助用时严格更短的对数 |
| 中断 | 另列中断次数和已消耗毫秒，不并入有效耗时 |

## English protocol

One operator reviews twelve distinct synthetic approval logs in one browser session. Each method gets the same six difficulty profiles and three valid archives. Both halves contain three tasks per method. Profiles switch methods between halves and never appear consecutively. The assigned positions give each method the same mean order. Date draws are unique within the session, including replaced attempts.

Archive only if the final event is Approved, the duration is at most 48 hours, and no event repeats. The assisted view adds elapsed time, repeat detection and the last event from the ProcessLens miner. The generator assigns the reference decision independently. The operator makes every decision. The answer key stays out of the displayed results and export until all twelve submissions.

The monotonic browser clock runs from the end of each render to submission. Rest between tasks. Pausing, opening help, exporting results, switching languages, hiding the page, losing focus or leaving the panel invalidates the current attempt. Its duration is reported separately. A fresh log replaces it under the same profile and method. Export JSON before reloading or switching workspaces. A completed session contains logs and decisions for independent review.

Time saved equals manual mean minus assisted mean across all submitted answers, including errors. Relative savings divide that difference by the manual mean. Accuracy change is assisted minus manual. Check false archives, unnecessary reviews, interruptions and paired differences before interpreting speed. This self-administered session does not verify identity or attention. Learning, order and device effects remain possible. One operator on synthetic data cannot establish financial returns.

## 自动检查 / Automated checks

Run `node tests/check-impact-timer.cjs` from the repository root. Tests use a controlled clock to verify task balance, label independence, computed features, interruption handling, duplicate submissions and aggregation. Simulated test durations are never loaded as participant results.
