# ProcessLens · 可选模型服务 / Optional model service

访客可直接使用本地预演。在线 AI 需登录，预览并确认后才会产生模型请求。
团队协作独立使用成员密钥与会话。创建团队时如未配置 `PROCESSLENS_TEAM_PASSWORD`，部署会沿用工作台密码。详见[团队配置与限制](Team.md)。


## 配置

1. 在 Cloudflare Worker 的 Settings → Runtime variables and secrets → Production 添加两个 Secret，分别为 `OPENAI_API_KEY` 和 `PROCESSLENS_PASSWORD`。已有密钥可保留。工作台密码请使用独立的长密码（12–128 位，忽略首尾空格，不以 sk- 开头）。保存并部署。旧的 PROCESSLENS_ACCESS_TOKEN 不再生效。
2. 使用仓库根目录 wrangler.toml 部署以创建 LOGIN_LIMIT 绑定。每个边缘节点按 IP 每分钟约允许 5 次登录尝试。此限制不控制模型费用。若本机开发，在私有 .env 中设置相同的两个变量，使用 Node 24 运行 npm run dev，打开 http://127.0.0.1:3911 。
3. 进入「本地助手」→「启用 AI」，只输入工作台密码。登录不调用模型。选择「填入示例」→「预览模型请求」，核对并移除敏感信息后再选择「发送并生成建议」。模型建议需手动应用。
4. 登录状态保留 7 天。退出登录会清除当前浏览器的 Cookie。要让所有已签发的会话失效，请更换工作台密码并部署。请勿把密码或 API Key 发给他人、提交到仓库或写入日志。

## 数据范围与限制

| 功能 | 发送内容 |
|---|---|
| 自然语言编排 | 输入文本、规则摘要及最多 60 个活动名 |
| 材料理解 | 输入的材料文本 |
| 异常分析 | 输入文本、参考路径、聚合耗时和偏差统计 |

服务端限制请求体 18,000 字节、文本 3,500 字符、单次输出 900 tokens。上游超时 60 秒，浏览器等待 75 秒，不自动重试。单次上限不能代替总费用上限。设置 `PROCESSLENS_LOCAL_ONLY=1` 可停用模型。测试使用模拟响应。

## English setup

Set OPENAI_API_KEY and PROCESSLENS_PASSWORD as production Worker secrets. Deploy with wrangler.toml for the LOGIN_LIMIT binding. Use a unique 12–128 character password without an sk- prefix. For local development use Node 24, a private .env file and npm run dev. The default model is gpt-4.1-mini, configurable via PROCESSLENS_MODEL.

POST /api/login accepts a password and sets a seven-day HttpOnly session cookie. POST /api/logout clears it from the browser. Rotate the password to invalidate all sessions. GET /api/assist reports configuration and session status. POST /api/assist requires a valid session. All POST routes require same-origin JSON and X-ProcessLens set to 1. Only confirmed model calls can incur fees.

### 排查失败

出现错误时只需记录错误代号和诊断编号。服务端只记录编号、阶段、状态码、耗时和错误分类，不记录原始请求、凭据或模型内容。日志是否保存取决于 Worker 的日志设置。

| 代号 | 含义 |
|---|---|
| CONNECT / READ / TIMEOUT | 服务端连接、读取中断或超时 |
| UPSTREAM_401 / UPSTREAM_429 | 上游拒绝密钥或限流、额度不足 |
| REDIRECT | 拒绝跟随重定向 |
| RESPONSE_JSON / RESULT_JSON | 上游响应或模型输出无法解析 |
| VALIDATION | 字段或证据不符合要求 |
| CLIENT_NETWORK / CLIENT_TIMEOUT | 浏览器网络异常或等待超时 |

GET /api/assist 只检查配置及版本，不会验证密钥有效性或消耗模型额度。超时后原请求可能已经送达，请勿连续重发。

## v1.3 · 结果复核

- 材料助手优先使用原文中可识别的唯一单号、货币金额和完整日期。可识别字母前缀加数字的常用单号、带单号或编号标签的纯数字编号、带货币符号或单位的金额和公历年月日。未知格式可能留空。多候选不自动选择。日期只验证格式及日历有效性，不判断业务含义。
- 模型字段与规则冲突时展示规则结果并提示复核。分派组冲突会同时展示两种建议。请核对后再手动关联。仅在日志中存在的编号可以关联。
- 异常分析中流程总量、偏离笔数、重复笔数均按实例统计。流转间隔按相邻事件统计。组间差值按两组每笔实例的累计时间计算。模型只提供假设与核查方式，含额外数字或部分绝对化措辞的回答会回退为本地核查建议。文字过滤无法证明假设成立。
- 运行 node tests/check-grounding.cjs 可离线复现字段和统计口径回归测试。在线结果展示服务端耗时与输入、输出用量，包含校验和接口等待时间。服务端不保存业务输入。不要用规则校正后的结果估计原始模型准确率。
