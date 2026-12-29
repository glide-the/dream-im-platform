<!-- [Input] Admin 正式发布回执、运行服务与迁移检查、Dream 设置页和公开接口验收。 -->
<!-- [Output] 记录个人授权上线、回退、再次发布及真实会话验证。 -->
<!-- [Pos] 2026-12-27 运维记录。省略登录信息、用户正文、私有配置和凭证明文。 -->

# Dream 个人 Token 发布与真实调用验收

2026 年 12 月 27 日，时间按北京时间记录。Admin、Dream Web 与后端上线。测试授权已撤销，验证会话和审计记录保留。

## 发布与数据库

| 范围 | 操作与证据 |
| --- | --- |
| Admin | [ea449e748130](https://github.com/glide-the/dream-im-platform/commit/ea449e7481308af2be33b315461dc75a26757915) 仅发布鉴权和 0088 相关改动。[独立 CI](https://github.com/glide-the/dream-im-platform/actions/runs/52046702696) 的确定性检查与迁移检查均通过。 |
| 迁移 | 核对内网现用主库身份、五个角色连接与前 88 条迁移摘要，唯一待执行项为 0088。使用当前部署的 `node packages/db/dist/migrate.js --through 0088_foamy_tana_nile` 明确限定迁移目录与外部数据库，退出 0。发布后 `--check` 退出 0，89/89，待执行 0。已核对表、权限、迁移摘要及 `identity.dream-personal-token.v1`。 |
| 首次发布 | [运行 52046703575](https://github.com/glide-the/dream-im-platform/actions/runs/52046703575) 构建成功，新服务在本机就绪。公网回检出现 URLError，接收器恢复了原应用。迁移保持。直连探测超时，正式代理线路连续三次 preflight 返回 200。无法据此确定首次故障的根因。 |
| 再次发布 | [运行 52048289744](https://github.com/glide-the/dream-im-platform/actions/runs/52048289744) 由同一提交重新手动触发。公网机转交制品，内网机 172.24.244.97 的 ink-memory-admin.service 以 ink-admin 身份使用 `pnpm run start`。11:13 构建与部署均成功。进程目录、制品提交、构建编号 `guGQytFwboSpbyxYo1nh1`、私有配置一致。内外网登录页均返回 200，未授权的内部鉴权请求返回 401。 |
| Dream | 以原 3ba2edce3745 为基础，私有版本 `e1e02a571557419ba2a27559d3c63905da440776`，Web 构建编号 `xjkfgIQF-rj4OXUC-fb6P`。离线锁定安装与 `pnpm run build:docker` 退出 0，脚本生成 Next standalone。没有启动 Docker 构建。校验制品、4 个管理路由和 11 个静态资源后，于 11:14 依次切换 ink-dream-backend 和 ink-dream-web 的工作目录，切换脚本退出 0。健康页、设置页返回 200，匿名管理请求返回 401。未公开推送 Dream 源码。 |

## 正式账号验证

临时 Chrome 会话通过正常登录进入[常规设置](https://ink-frontend.suoxya.com/story-workspace/settings)。在界面创建具备调用 Agent 权限的 7 天 Token，验证创建响应禁止缓存，列表不回传明文。单独的外部客户端以此凭证访问本人资料返回 200，访问凭证管理接口返回 403。通过界面续期 7 天，原值调用仍返回 200。

使用账号当前配置的 GPT-6.1 Sol，通过 Dream Claude Agent 发起一次单轮测试。创建会话与流式响应均返回 200，共 14 个事件，校验串匹配，正常结束，无工具调用。重新读取会话确认助手回复已保存。仅针对测试授权及会话核对审计和 Gateway 状态，用户消息与助手回复各一条，Gateway 请求一条，结果 succeeded，状态 settled。

通过界面确认撤销后，同一凭证请求本人资料及 Agent 接口均返回 401，错误码为 PERSONAL_TOKEN_INVALID。拒绝检查没有发送新的模型消息。刷新后撤销状态与最后使用时间均存在，创建、续期和撤销各有一次审计。验收程序退出 0。

## 恢复与保留

- Admin 沿用[正式发布与恢复流程](../deploy.md)。仅恢复应用时保留同一数据库及 0088。
- Dream 通过两个服务的 `70-pat-e1e02a57.conf` 指向新目录。原 3ba2edce3745 目录继续提供 Python、CLI 和沙箱运行依赖，必须保留。需要回退时仅撤回本次两个工作目录覆盖项，重载 systemd 后依次恢复原服务并复核健康页。私有增量版本包和切换回执在服务器受限目录 `/root/ink-dream-pat-e1e02a571557` 中。
- 本次验证覆盖已部署的 Web 和后端。没有发布移动客户端或验证其他模型，未变更现用出口、服务身份和数据库拓扑。
