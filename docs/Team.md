# 团队协作与实验版本

[团队空间](https://processlens.lee00c-05.workers.dev/#team) · [只读演示](https://processlens.lee00c-05.workers.dev/#team-demo) · [English](#english)

## 快速体验

打开只读演示，比较零售邮件方案的两个版本。第一版按 50% 覆盖率测算，复核人提出名额限制后，第二版改为 25%，对应 8,000 个名额。可以对照参数、复核意见与操作记录。演示使用示例成员和历史，不会写入团队数据库。

真实协作按以下顺序进行。

1. 管理员用部署者设置的创建密码建立团队，立即将只显示一次的个人密钥保存到密码管理器。
2. 管理员选择角色，私下转交一次性邀请码。成员在 24 小时内加入，自行保存个人密钥。之后每人只用自己的密钥登录，无需获取创建密码、其他成员密钥或模型 API Key。
3. 编辑先在本机完成分析，再选择要共享的汇总，核对预览并提交首版。修改参数后，选择同一实验提交下一版。每次提交都需要主动确认。
4. 由另一名有复核权限的成员比较版本、填写意见并决定是否通过。需要修改时，编辑提交新版本再次送审。在线成员会收到站内提示，离线期间的消息可在重新登录后查看。

## 实时更新与消息中心

- 进入「团队协作」并登录后，状态栏显示连接状态。线上工作台通过同源 WebSocket 接收变动信号，然后按当前权限读取数据。团队页打开且连接有效的成员才计入在线人数。同一成员的多个标签页只计一次。管理员在「成员管理」可查看每人的状态。关闭页面、后台休眠或网络异常可能延迟离线显示。
- 断线后客户端自动重连并校对最新记录。连接不可用时，前台页面约每 15 秒检查一次，本机开发服务约每 4 秒检查一次。离开团队页会停止监听。只读演示与单文件版不建立团队连接。
- 填写意见和预览共享内容时，收到变动会先提示核对，避免刷新覆盖输入。未提交的文字仅暂存在当前页面，离开前请自行保留。服务器仍会拒绝基于过期版本的提交。
- 「消息中心」显示加入团队后其他成员提交、恢复、评论和复核的记录。选择标题可定位相应版本。单条已读和全部已读只影响本人。全部已读以打开消息列表时的最新记录为界。消息每页 20 条。站内通知无需浏览器通知权限，也不会发送邮件。

## 数据管理

仅管理员可读取真实数据库统计和下载业务备份。只读示例的统计与差异均由模拟记录生成。

1. 在「数据管理」确认 SQLite 占用空间、实验和版本数、评论与复核数、审计条数。关联检查覆盖版本顺序、恢复来源和讨论引用，不能替代磁盘检测。
2. 选择「下载团队备份」，将文件保存至受控位置。文件含实验标题、各版汇总、署名、意见、复核结论与已删减敏感字段的操作历史。文件为明文 JSON。登录密钥、会话、邀请码、当前成员权限和个人已读记录均不导出。上次备份请求的时间无法证明下载已成功。
3. 在同一团队的「核对本机文件」选择文件。浏览器校验大小、结构、团队标识、SHA-256 校验和及记录关联，再与当前数据比较。校验和用于发现意外损坏，不能证明文件来源。文件不会上传。预览显示新增、仅当前团队有、变更及相同的实验，**不执行导入或回滚**。
4. 先核对刚下载的文件，再用较早的文件比较差异。若分页导出期间有实验变动，重新发起备份。单文件最多 64 MiB，审计记录最多 10 万条。

### v2.7.4 · 每日归档

线上团队升级后，任一成员首次成功访问团队即会启动归档。首次任务安排在 5 分钟内，之后每天北京时间 02:00 运行，关闭网页后仍会执行。管理员也可以在「数据管理」选择「创建快照」。只读演示使用模拟数据，本机开发服务仅支持手动快照。

- 每个团队用独立的 SQLite 归档库存储压缩后的业务快照，相同内容复用存储。每日、手动和恢复前快照均保留 90 天，在归档任务或访问归档时清理过期记录。
- 管理员可查看最近成功时间、下次任务和异常提示。失败后依次间隔 1、5、15、60、240 分钟重试，最迟在下个每日任务重新开始。若提示容量不足，请及时下载本机副本并核对。
- v2.7.6 将单份快照大小和归档库总用量分开显示。单份快照压缩前最多 32 MiB，审计记录最多 100,000 条。任一指标达到 80% 时提醒，超限后暂停新建快照和恢复预览，历史快照仍可下载。
- 快照按记录分段生成，逐段压缩和校验，全部通过后才提交清单。旧版快照仍可读取，下载文件沿用原有 JSON 格式。
- 每团队的归档预算为 768,000,000 字节，按压缩内容和预估开销计，达到 80% 提醒，最多 4,096 条。平台账户配额也可能提前限制写入。业务库和归档库共用同一 Cloudflare 账户，无需 R2。重要数据请定期另存到受控位置。

### v2.7.5 · 从历史快照恢复

1. 管理员在「数据管理」的「历史快照」选择「预览恢复」。逐项检查参数变化、各版本的复核状态和评论增减数量。v2.7.6 会对比两侧最新版本的参数，即使版本号相同也会提示变化。每项实验最多列出 32 个参数变化，超出的部分计入总数。没有变化时无需恢复。**恢复会替换整个团队的实验、版本、评论和复核结果**，快照之后新增的内容将离开当前工作区。只想取回某个实验的参数时，使用实验详情中的单版恢复。
2. 预览有效期 5 分钟。确认后输入 `RESTORE`，选择「备份当前数据并恢复」。系统先写入并回读校验恢复前快照，再在事务中替换业务记录，保留成员、权限、凭据、邀请和审计历史。预览过期、期间数据变化、快照校验失败或备份失败时，恢复会停止。
3. 刷新检查结果。如需撤销，在历史中找到对应的「恢复前快照」，重新预览并确认。若恢复后又有同事提交了修改，请先核对这些新内容。

**隔离演练**　运行 `npm test` 验证重复触发、90 天清理、容量不足、备份中断、损坏、并发恢复与撤销。运行 `npm run build` 并安装 Wrangler 4 和 ws 8 后，执行 `node tests/check-workerd-live.mjs`，在临时环境缩短首次任务的等待时间，联测 SQLite、定时任务和 WebSocket。

## 共同执行干预任务

在「干预任务」选择尚未处理的本机 B 组队列，确认类别和数据范围后再共享。管理员和编辑可认领、交接、记录执行成本及结果状态。复核人和只读成员也可查看任务与费用。执行人需在外部业务系统完成获授权的实际操作。

队列与实验快照分开保存。恢复实验、删除本机批次或重开任务均不能撤回已经发生的干预。发起人请妥善保留本机映射，结算前刷新团队队列，再取回执行情况和成本。详见[执行与收益指南](Execution.md)。

## 角色与版本

| 角色 | 查看实验和版本 | 评论 | 提交及恢复版本 | 独立复核 | 查看审计 | 管理成员与邀请 |
|---|---|---|---|---|---|---|
| 管理员 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 编辑 | ✓ | ✓ | ✓ | — | — | — |
| 复核人 | ✓ | ✓ | — | ✓ | ✓ | — |
| 只读成员 | ✓ | — | — | — | — | — |

管理员也不能复核自己提交的版本。每版只能有一次复核结论，评论与复核意见保留在对应版本。复核只记录团队决定，不会触发真实投放或业务执行。

提交新版、评论、复核和恢复时，服务器核对当前版本号。若同事已提交新版，旧页面的操作会被拒绝。请刷新、核对差异后再决定是否重新提交。网络中断后也应先查历史，避免重复操作。

恢复旧版会把当时的汇总复制成一个新的待复核版本，并记录来源版本号。原版本、讨论和复核结论都保留。已创建实验的标题及类型固定，比较不同研究时建议分别建立实验。

## 共享内容与安全边界

工作台不会自动同步本机日志、CSV 明细、客户编号或整个工作区。团队空间支持以下四类内容。

| 来源 | 共享内容 |
|---|---|
| 干预任务 | 单独确认后共享的队列标识、任务类别、匿名序号、截止时间、执行成员、状态、原因码、操作时间与变动成本。逐笔业务结果和损失留在本机。 |
| 已有实验 | 公开案例或本机导入的分组统计、分配方案和金额汇总。导入组名替换为 A、B 等字母。 |
| 零售投放回测 | 覆盖率、邮件选择、毛利率及成本假设。成员使用内置汇总重新计算结果。 |
| 干预实验 | 已有结果的批次可共享计划参数、组别计数、缺失、成本、损失与执行情况汇总。 |

服务器校验字段和取值。自报数据仍由提交者核实。团队名称、成员显示名、标题、版本说明与评论也会保存。小样本汇总仍可能识别个人，请在共享前检查，勿写入个人资料、机密或任何密钥。团队内所有角色均可查看已共享的实验，没有单项实验的私有权限。

团队会话使用独立的 HttpOnly Cookie，有效期 12 小时。同一成员重新登录会使先前会话失效。团队数据库只保留个人密钥、邀请码和会话令牌的摘要。

- 已登录但丢失个人密钥时，可在当前会话中更换密钥，立即保存新密钥。旧密钥随即失效。
- 会话也已失效时，系统无法找回原密钥。普通成员可请管理员停用旧身份并重新邀请，需换用新的显示名。停用会撤销访问，历史记录、已提交内容以及对方已下载的文件仍保留。
- 创建密码只能建立新团队。管理员同时失去个人密钥和有效会话时，当前版本没有自助找回或转移管理权的途径。

## 审计、容量与备份

管理员和复核人可按时间倒序查看已记录的团队操作，包括登录、成员管理、版本提交、恢复、评论和复核。记录含时间、操作人、当时角色、对象及操作摘要。版本正文和意见请查看具体实验。审计不涵盖全部读取和失败请求。

**在审计页面使用页顶导出，只会得到当前页的最多 50 条记录。** 需要多页时逐页保存。实验列表导出为概览，单项实验详情导出可保留该实验的版本和讨论。请对导出文件采取与原数据相同的访问限制。

| 范围 | 限额 |
|---|---|
| 每团队 | 累计 100 个成员记录，含停用成员。最多 30 个有效待用邀请和 50 个实验。 |
| 每实验 | 最多 30 个版本、200 条普通评论。复核意见另计。 |
| 每次提交 | 实验汇总最多 8 KiB，请求体最多 16 KiB。标题最多 80 字符，说明或评论最多 500 字符。 |

实验版本恢复只适用于仍可访问的团队。导出的 JSON 和浏览器本机存档均无法重建完整团队数据库、登录凭据或成员权限。手动业务备份只能预览，暂不支持全库导入或跨环境同步。正式使用前，部署者应另行制定存储备份、恢复验证和保留策略。

## 部署与本机开发

线上请求通过同源 `POST /api/team` 进入 Cloudflare Worker。每个团队的业务库和归档库分别使用独立的 SQLite Durable Object。服务端在事务内核对身份、角色和版本，将业务变更与相应审计记录一起提交。线上客户端通过同源 `GET /api/team/live` 建立连接，数据库提交后分发通知。团队协作不调用模型接口。

- **Cloudflare**　从仓库根目录按 [wrangler.toml](../wrangler.toml) 部署。入口为 `worker/cloud.mjs`，构建命令会生成便携服务包。保留 `TEAM_ROOMS` 与 `TEAM_ARCHIVES` 两个绑定、两条 SQLite 迁移记录以及 `LOGIN_LIMIT`。仅发布静态 HTML 时无法连接团队数据库。
- **创建密码**　可在 Workers 的 Secret 中单独设置 `PROCESSLENS_TEAM_PASSWORD`。未单设时沿用 `PROCESSLENS_PASSWORD`。建议单独设置并限制知悉范围，避免所有持有工作台密码的人都能创建团队。密码长度为 12 至 128 个字符，不能使用模型 API Key。请勿将密钥写入源码。
- **本机 SQLite**　使用 Node.js 24，在仓库根目录运行 `npm run dev`，打开 [本机团队空间](http://127.0.0.1:3911/#team)。默认只监听回环地址，本机开发创建团队无需线上密码。勿将该开发端口转发到公网。更换端口可设置 `PORT` 环境变量。
- **存储位置**　默认每个团队在 `.processlens/teams/` 下使用独立的 SQLite 文件，可用 `PROCESSLENS_TEAM_DIR` 指定受控目录。同一目录可跨重启保留记录。备份本机开发数据时应先停止服务再复制完整目录，并保护备份文件。托管预览和 `--port` 启动模式禁用该本机绑定。

## English

Try the [read-only demo](https://processlens.lee00c-05.workers.dev/#team-demo) to compare a 50% retail audience with the revised 25% plan. The example does not write to a team. In the [team workspace](https://processlens.lee00c-05.workers.dev/#team), an owner creates a team and issues single-use invitations valid for 24 hours. Each member saves a personal key and signs in with it. Sessions last 12 hours. A fresh sign-in ends the previous session.

**Intervention tasks.** Owners and editors can share an untouched B queue with explicit confirmation. All team members can see anonymous task numbers, category, deadlines, ownership, action history and operating costs. Keep the source mapping locally. Study snapshots do not include or rewind the task ledger. Refresh and pull execution data before settlement. [Execution guide](Execution.md#english)

Editors and owners explicitly publish selected aggregates or targeting settings. Local records do not sync automatically. Reviewers and owners can review another member’s revision and inspect the audit log. Viewers can read shared experiments. Refresh before retrying a stale change. Restoring a revision creates a new pending version and preserves the history. Disabling access keeps past contributions.

Save each key when issued. Rotate a lost key while signed in. Otherwise an owner can deactivate a member and invite a replacement under a new name. An owner who loses both key and session has no self-service recovery. Audit exports include only the visible page of up to 50 entries. JSON exports cannot restore a full team.

The live workspace counts connected members once per person. Only an owner sees per-member presence. WebSocket events carry change markers. The page reads authorized content over HTTP, checks for missed changes after reconnecting, and falls back to polling when necessary. The local Node server uses polling. Drafts are temporary. The inbox lists colleagues’ publications, comments and reviews since joining. Marking a page of notifications as read never marks later arrivals.

**Data management** is for owners. Check storage and record links, download the business backup, then select the same file to verify it. The browser checks the team, schema, references and SHA-256 checksum and compares with a fresh snapshot without uploading the file. A checksum cannot authenticate the origin. Backups contain plain-text names, notes, revisions and redacted activity. Keep them private. No keys, invitations, access grants or read receipts are exported. Maximum 64 MiB and 100,000 audit rows. A logged request does not guarantee that the download completed. Local files are for comparison only.

**Scheduled archives (2.7.4).** Open each existing team once after upgrading. The first authenticated visit schedules a snapshot within five minutes. Later runs are scheduled for 02:00 Asia/Shanghai, even with the browser closed. Check the last success, next attempt and alerts under Data management. Failed jobs retry after 1, 5, 15, 60 and 240 minutes, up to the next daily run. Each team has a separate SQLite archive. All snapshot types expire after 90 days. As of 2.7.6, the separate snapshot meter warns at 80% of 32 MiB uncompressed or 100,000 audit rows. Above either limit, new snapshots and restore previews pause. Existing snapshots remain downloadable. Each segment is compressed and verified before the manifest is committed. Earlier snapshots remain readable and downloads keep the same JSON format. The archive budget is 4,096 entries and an estimated 768 MB per team, with a storage warning at 80%. Account quotas may apply earlier. Both databases share one Cloudflare account. Keep a separate local copy. No R2 setup is needed.

**Team recovery (2.7.5).** Owners can create a snapshot or preview a saved one. Compare the latest parameters even when revision numbers match. The preview shows up to 32 field changes per experiment, review transitions and counts of added and removed comments. The preview expires after five minutes. Type `RESTORE` to replace all shared studies, versions, comments and reviews. A verified pre-restore copy is required. Stale previews and corrupted copies stop the operation. Members, access, invitations and audit history remain intact. To undo, preview the pre-restore snapshot and confirm again. For one study, restore a single revision instead. Local Node supports manual snapshots only. The bundled demo is read-only.

Production uses two SQLite Durable Objects per team, bound as `TEAM_ROOMS` and `TEAM_ARCHIVES`. Keep the bindings and migrations in [wrangler.toml](../wrangler.toml). Set the `PROCESSLENS_TEAM_PASSWORD` secret for team creation or the deployment falls back to `PROCESSLENS_PASSWORD`. For local testing, run `npm run dev` with Node.js 24 and use [loopback](http://127.0.0.1:3911/#team). The default database directory is `.processlens/teams/`. Override it with `PROCESSLENS_TEAM_DIR`. Keep the development server private.
