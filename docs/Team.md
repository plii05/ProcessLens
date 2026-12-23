# 团队协作与实验版本

[团队空间](https://processlens.lee00c-05.workers.dev/#team) · [只读演示](https://processlens.lee00c-05.workers.dev/#team-demo) · [English](#english)

## 快速体验

打开只读演示，比较零售邮件方案的两个版本。第一版按 50% 覆盖率测算，复核人提出名额限制后，第二版改为 25%，对应 8,000 个名额。可以对照参数、复核意见与操作记录。演示使用示例成员和历史，不会写入团队数据库。

真实协作按以下顺序进行。

1. 管理员用部署者设置的创建密码建立团队，立即将只显示一次的个人密钥保存到密码管理器。
2. 管理员选择角色，私下转交一次性邀请码。成员在 24 小时内加入，自行保存个人密钥。之后每人只用自己的密钥登录，无需获取创建密码、其他成员密钥或模型 API Key。
3. 编辑先在本机完成分析，再选择要共享的汇总，核对预览并提交首版。修改参数后，选择同一实验提交下一版。每次提交都需要主动确认。
4. 由另一名有复核权限的成员比较版本、填写意见并决定是否通过。需要修改时，编辑提交新版本再次送审。刷新可获取其他成员的更新。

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

工作台不会自动同步本机日志、CSV 明细、客户编号或整个工作区。团队空间支持以下三类内容。

| 来源 | 共享内容 |
|---|---|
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

实验版本恢复只适用于仍可访问的团队。导出的 JSON 和浏览器本机存档均无法重建完整团队数据库、登录凭据或成员权限。当前应用没有全库备份导入或跨环境同步功能。正式使用前，部署者应另行制定存储备份、恢复验证和保留策略。

## 部署与本机开发

线上请求通过同源 `POST /api/team` 进入 Cloudflare Worker。每个团队对应一个独立的 SQLite Durable Object。服务端在事务内核对身份、角色和版本，将业务变更与相应审计记录一起提交。客户端按需刷新，没有实时推送。团队协作不调用模型接口。

- **Cloudflare**　从仓库根目录按 [wrangler.toml](../wrangler.toml) 部署。入口为 `worker/cloud.mjs`，构建命令会生成便携服务包。保留 `TEAM_ROOMS` 对 `TeamRoom` 的绑定、SQLite 迁移记录和 `LOGIN_LIMIT`。仅发布静态 HTML 时无法连接团队数据库。
- **创建密码**　可在 Workers 的 Secret 中单独设置 `PROCESSLENS_TEAM_PASSWORD`。未单设时沿用 `PROCESSLENS_PASSWORD`。建议单独设置并限制知悉范围，避免所有持有工作台密码的人都能创建团队。密码长度为 12 至 128 个字符，不能使用模型 API Key。请勿将密钥写入源码。
- **本机 SQLite**　使用 Node.js 24，在仓库根目录运行 `npm run dev`，打开 [本机团队空间](http://127.0.0.1:3911/#team)。默认只监听回环地址，本机开发创建团队无需线上密码。勿将该开发端口转发到公网。更换端口可设置 `PORT` 环境变量。
- **存储位置**　默认每个团队在 `.processlens/teams/` 下使用独立的 SQLite 文件，可用 `PROCESSLENS_TEAM_DIR` 指定受控目录。同一目录可跨重启保留记录。备份本机开发数据时应先停止服务再复制完整目录，并保护备份文件。托管预览和 `--port` 启动模式禁用该本机绑定。

## English

Try the [read-only demo](https://processlens.lee00c-05.workers.dev/#team-demo) to compare a 50% retail audience with the revised 25% plan. The example does not write to a team. In the [team workspace](https://processlens.lee00c-05.workers.dev/#team), an owner creates a team and issues single-use invitations valid for 24 hours. Each member saves a personal key and signs in with it. Sessions last 12 hours. A fresh sign-in ends the previous session.

Editors and owners explicitly publish selected aggregates or targeting settings. Local records do not sync automatically. Reviewers and owners can review another member’s revision and inspect the audit log. Viewers can read shared experiments. Refresh before retrying a stale change. Restoring a revision creates a new pending version and preserves the history. Disabling access keeps past contributions.

Save each key when issued. Rotate a lost key while signed in. Otherwise an owner can deactivate a member and invite a replacement under a new name. An owner who loses both key and session has no self-service recovery. Audit exports include only the visible page of up to 50 entries. JSON exports cannot restore a full team.

Production uses a separate SQLite Durable Object per team. Keep the bindings and migrations in [wrangler.toml](../wrangler.toml). Set the `PROCESSLENS_TEAM_PASSWORD` secret for team creation or the deployment falls back to `PROCESSLENS_PASSWORD`. For local testing, run `npm run dev` with Node.js 24 and use [loopback](http://127.0.0.1:3911/#team). The default database directory is `.processlens/teams/`. Override it with `PROCESSLENS_TEAM_DIR`. Keep the development server private.
