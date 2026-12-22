# ProcessLens · 可选模型服务 / Optional model service

访客可直接使用本地预演。在线 AI 需登录，预览并确认后才会产生模型请求。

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
