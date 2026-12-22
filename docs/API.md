# ProcessLens · 可选模型服务 / Optional model service

默认使用本地预演。静态网页和离线 HTML 不提供模型后端。使用同源服务时，工作台会查询配置状态。只有在预览输入、填写工作台访问码并确认后才会发送付费请求。

## 本机配置

1. 使用 Node 24，在项目根目录创建仅自己可读的 `.env` 文件。不要将密钥粘贴到聊天、网页输入框、源码或 GitHub 仓库。
2. 为 `OPENAI_API_KEY` 填写自己的 OpenAI 密钥。另用 `node -p "require('node:crypto').randomBytes(32).toString('hex')"` 生成随机访问码，填入 `PROCESSLENS_ACCESS_TOKEN`。访问码只用于工作台授权，必须和 API Key 不同。
3. 运行 `npm run dev`，打开 http://127.0.0.1:3911 。进入「本地助手」，填入示例并点击「预览模型请求」。只有显示模型名且出现预览按钮时才表示两项配置已就绪，密钥有效性需实际请求验证。
4. 核对预览中的每个字段，移除个人信息与商业机密。输入独立访问码并确认。模型建议需要手动应用。修改配置后重启服务。

## Cloudflare Worker

从仓库根目录使用 wrangler.toml 构建。部署到自己管理的 Worker 后，在对应环境的 Secrets 分别设置上述两项。不要把值写入 wrangler.toml 或构建日志。仅配置 GitHub Actions Secrets 不会自动传给运行中的 Worker。访问码持有人可产生费用，邀请他人体验时建议只共享离线版。公开开放在线服务前另加限流和预算控制。

## 数据范围与限制

| 功能 | 发送内容 |
|---|---|
| 自然语言编排 | 输入文本、规则摘要及最多 60 个活动名 |
| 材料理解 | 输入的材料文本 |
| 异常分析 | 输入文本、参考路径、聚合耗时和偏差统计 |

服务端限制请求体 18,000 字节、文本 3,500 字符、单次输出 900 tokens。上游超时 60 秒，浏览器等待 75 秒，不自动重试。单次上限不能代替总费用上限。设置 `PROCESSLENS_LOCAL_ONLY=1` 可停用模型。测试使用模拟响应。

## English setup

Use Node 24. Set **OPENAI_API_KEY** and a separate **PROCESSLENS_ACCESS_TOKEN** in a private local .env file, then run `npm run dev`. Generate the latter with the random code command above. It must contain 32–128 URL-safe letters, digits, underscores or hyphens. Enter only the workspace code in the confirmation dialog. Never enter an API key in the browser. Hosted deployments require the same two secrets on the Worker. The default model is gpt-4.1-mini, configurable via PROCESSLENS_MODEL. PROCESSLENS_LOCAL_ONLY=1 disables remote calls.

GET /api/assist reports configuration only. POST requires a same-origin JSON request with a workspace bearer token. Review and redact every preview. Usage can incur fees. No external model calls run during CI.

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

### 验证访问码

在请求预览中选择「仅验证访问码」。该操作只向当前工作台发送访问凭据，不上传业务输入，也不调用模型。通过后需另行确认才能生成建议。访问码与密钥须不同，访问码不能以 sk- 开头。服务端忽略首尾空白。

GET /api/assist returns a setup category when disabled. KEY_MISSING and ACCESS_MISSING indicate missing or empty settings. ACCESS_INVALID indicates an invalid workspace code. LOCAL_ONLY means remote calls are disabled. The access-only check sends no model input and does not verify OpenAI credentials.
