<!-- [Sync] 2026-12-31: 统一应用公网出口。发布接收器单独保留回环兼容入口。 -->
<!-- [Sync] 2026-12-31: 修订 VPC 直连、来源限制、代理兼容要求及公网旧库退役后的回滚边界。 -->
<!-- [Sync] 2026-12-24: 发布制品落在内网 Admin 主机，公网 ECS 保留原入口和代理。 -->
<!-- [Sync] 2026-11-12: 按次发布期限保持20分钟默认；登记慢速制品传输与正常Admin发布回执。 -->
<!-- [Sync] 2026-11-12: 订阅周期任务绑定当前Admin release，以独立systemd timer执行原续期服务。 -->
<!-- [Sync] 2026-11-08: 指定域名出口已核对为ECS本机Docker NAT代理，价格目录沿既有Tinyproxy接入。 -->
<!-- [Sync] 2026-11-08: 统一发布脚本测试入口，补充阶段性重试、原制品恢复与root receiver独立维护。 -->
<!-- [Sync] 2026-11-08: 当前发布改为GitHub手动Actions，在Linux runner构建完整制品，ECS保持start:embedded与原数据库。 -->
<!--
[Input] The confirmed SSH host, exact Admin source release, private runtime configuration and existing PostgreSQL data.
[Output] Complete-artifact Admin deployment with explicit database topology, data transfer and service verification.
[Pos] Authoritative Admin deployment guide; container tooling is not the SSH release path.
[Sync] 2026-10-25: remove retired ECS Docker instructions and use the agreed native pnpm entrypoint.
[Sync] 2026-10-29: add the complete service creation, maintenance, logging and usage-record companion.
[Sync] 2026-10-29: scope production operations to ECS; move temporary workstation bridges to an incident record.
[Sync] 2026-10-31: disable swap/zswap and allow systemd to restart Admin after OOM.
[Sync] 2026-11-02: require capacity checks before building and document prebuilt recovery through start:embedded.
-->
<!-- [Sync] 2026-11-14: document external PostgreSQL receiver and workflow topology assertions; activation is a separate operational cutover. -->
# Ink Memory Admin 部署

本指南仅说明线上 ECS 的部署。各项 systemd 服务的完整配置、创建步骤、启停与更新、日志、限速恢复和操作记录，见[Admin 线上服务创建、维护与使用记录](deploy-services.md)。所有运维命令在对应 ECS 上执行。

**现用拓扑（2026-12-31）**  `39.97.252.88`（内网 `172.24.244.96`）保留原 IP、域名、证书和受限 SSH 发布入口。`172.24.244.97` 运行 Admin、Gateway、订阅定时任务与独立的 PostgreSQL 服务。应用按 `INK_DATABASE_MODE=postgres` 启动，五个角色经 `127.0.0.1:54329` 访问现用数据库。[历史迁移](verification/external-postgresql-cutover-20261114.md)的公网源库及旧 Docker 数据库卷已退役。发布和回滚不得在公网机初始化数据库。

- Nginx 的普通请求和登录回调都直连 `172.24.244.97:3000`。保留两端 `127.0.0.1:3000` 供原有客户端和发布健康检查使用。公网 IP 和域名都要验证登录页、鉴权与流式转发。
- Admin 与订阅服务在进程启动前分别设置 `HTTP_PROXY=http://172.24.244.96:17892` 和 `HTTPS_PROXY=http://172.24.244.96:17892`，保留 `NODE_OPTIONS` 中的 `--use-env-proxy`、ARMS 和内存参数。小写同名变量保持未设置，或与大写值一致。不要用 Next 启动后加载的环境文件替代进程配置。
- `NO_PROXY` 精确列出 `localhost,127.0.0.1,::1,[::1],172.24.244.96,172.24.244.97,100.100.100.200` 等已核准内网目标。发布后核对实际进程和代理连接，验证 Provider 及 models.dev，检查原内网访问。应用忽略旧 `MODEL_EGRESS_PROXY_URL` 和数据库开关。保留回环端口供受限发布接收器与旧版回滚使用。
- 启动前核对[两端防火墙和兼容端口](deploy-services.md#服务清单与职责)。跨机访问仅允许 `.96 → .97:3000` 和 `.97 → .96:17892`。保持 `ink-admin-link.service` 停用，保留 ARMS 预加载、禁用交换及同机数据库的内存余量。
- `ADMIN_SSH_HOST` 继续指向公网机。公网机仅转交受限发布命令与制品，实际接收器安装在内网机。确认 `preflight postgres` 返回内网机身份。订阅任务只启用一份。回滚前区分两台机器上同名的接收脚本。
- Artifact 工作区须只读挂载。验收时单独核对文件新鲜度，迁移时的一次复制无法保证后续同步。

## 订阅周期自动推进

订阅周期逻辑位于 `app/lib/subscriptions/period-worker.ts` 与 `app/lib/subscriptions/service.ts`。线上主机使用 [systemd service](../deploy/systemd/ink-memory-subscription-periods.service.template) 和 [timer](../deploy/systemd/ink-memory-subscription-periods.timer.template) 定时执行[原服务入口](../scripts/run-subscription-period-worker.sh)。HTTP `POST /api/internal/subscriptions/periods` 保留为配置独立 worker secret 的外部调度入口。

本机调度以 Admin 原运行账户执行，每次从 `INK_ADMIN_APP_SERVICE` 的有效 `WorkingDirectory` 读取当前 release，使用配置的 `INK_ADMIN_NODE_BIN`、原 `.env.local`、依赖及 `advanceDueSubscriptions`。任务只关闭自身进程的数据库连接池。Admin 停止或 release 缺少原入口时任务退出，后续触发重新读取当前 service。业务规则、月度锚点、行锁、幂等键、额度及审计沿用原订阅服务。

安装前核对 service、运行账户、Node 路径、物理可用内存和当前业务负载。将脚本安装到 root 所有的稳定运维路径，渲染模板中的 service、账户、Node、脚本、执行期限和检查间隔，校验 unit 后执行 `systemctl daemon-reload` 与 `systemctl enable --now ink-memory-subscription-periods.timer`。主机轮询间隔属于运维配置；月度订阅边界继续按原订阅锚点计算。

验收核对 timer 的下次触发、oneshot 的退出码、处理数量、结果计数及持久化的 `period_boundary` 审计；重复触发应处理零条已完成边界。任务日志只记录计数和安全错误码。恢复时停止并禁用本任务的 timer，保留既有订阅、额度、历史事件及 Admin 主服务。

## GitHub 手动打包发布（当前入口）

参考用户指定的`-Ink-Memory/.github/workflows/deploy-pages.yml`，构建与发布采用独立job。Admin使用[deploy-admin.yml](../.github/workflows/deploy-admin.yml)，仅注册`workflow_dispatch`，运行分支限定`main`。push、PR、合并和定时任务均无部署动作；原test.yml继续执行CI检查。[GitHub workflow语法](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)定义手动事件和并发规则。

1. 打开GitHub仓库Actions，选择 **Build and deploy Admin (manual)**。
2. 点击 **Run workflow**，选择`main`并运行。build job执行锁定依赖安装、配置／单元／lint／完整类型检查和Next构建，打包完整Linux源码、依赖闭包与构建输出。
3. deploy job从同一次运行读取制品，使用`admin-production`环境的专用SSH key，严格核对已登记host key；受限入口校验主机、摘要、Node版本、磁盘、内存、原完整制品、配置和数据库目录。
4. check-only迁移检查通过后，按root receiver配置切换原systemd到候选：`postgres`使用`pnpm run start`，明确的`embedded-postgres`实例才使用`start:embedded`。本机健康或公网路由检查失败时恢复前一应用drop-in及完整制品，保留同一现用数据库；成功输出source SHA、BUILD_ID、前后release路径、数据库身份和publicHttp200。登录页200属于HTTP检查，真实账户、业务与模型验收单列。

构建预算只作用于GitHub runner。ECS无构建、依赖安装、全库备份或自动DDL；存在pending migration、身份／配置／依赖／摘要差异时，在服务切换前停止。前向schema发布沿原Admin显式迁移流程单独执行，0086已发布能力由迁移记录核对。所有发布共享一个并发组，`cancel-in-progress=false`，主机再使用文件锁；重复执行以新手动运行建立独立release目录。

仓库变量：`ADMIN_NODE_VERSION`。环境变量：`ADMIN_SSH_HOST`、`ADMIN_SSH_PORT`、`ADMIN_SSH_USER`、`ADMIN_PUBLIC_ORIGIN`。环境secrets：`ADMIN_DEPLOY_SSH_KEY`与`ADMIN_DEPLOY_KNOWN_HOSTS`。专用公钥保留现有authorized_keys，仅附加带`restrict`和固定command的发布入口；原个人SSH key保持在原位置。`admin-production`仅允许main，部署执行无需新增人工确认。

内网主机上的接收脚本[admin-action-deploy.py](../scripts/admin-action-deploy.py)安装为root所有，配置保存在服务器`/etc/ink-memory-admin/github-deploy.json`，权限0600。配置明确原实例、service、运行用户、Node/pnpm、release根、现用PostgreSQL根、本机／公网健康URL及本机预算；公网URL固定为当前Admin域名的`/admin/login`，preflight和激活后分别检查。脚本只接受`preflight`或四段具名deploy命令，退出任意shell／scp／端口转发路径。制品由[package-admin-release.mjs](../scripts/package-admin-release.mjs)生成，私有env保留在ECS，从原release复制并校验字节，不进入GitHub制品。

当前流程取代下文历史的服务器原地源码构建步骤。手动诊断、服务恢复及原迁移权限继续沿既有运维合同。

## 历史源码部署方式与范围

源码发布入口为 `pnpm local:stable`，执行 `pnpm build && pnpm run start:embedded`，由现有 PostgreSQL supervisor 启动 Admin、Gateway 和内嵌 PostgreSQL。目标服务器构建须先通过[构建内存与发布失败恢复手册](release-build-memory-and-recovery.md)的容量与恢复检查；资源不足时优先评估兼容主机准备完整候选。完整制品的运行与恢复复用已有 `pnpm run start:embedded`。本轮仅修订文档，实际 unit 与发布方式按维护时核对结果处理，不启动本机 Docker。

本次约定的 SSH 目标为 `root@39.97.252.88`，Admin 公网入口为 `https://ink-admin.suoxya.com`。SSH 登录身份与运行身份不同：内嵌 PostgreSQL 拒绝 root，应用和数据库必须使用专用非 root 服务账户。代码目录、服务名称、端口和数据目录以实际运行配置为准。

只部署 Admin 不包含发布 Dream。服务器上的旧 Dream 项目、遗留镜像或已退出容器不能作为当前部署方式的证据；Dream 数据表由 Admin PostgreSQL 持有，删除 Dream 项目不等于删除这些业务数据。

旧 `deploy/remote-ssh` Docker 发布入口、Compose 和配置投影器已移除。可复用的反向代理模板保留在 [`deploy/nginx/ink-memory-admin.conf.template`](../deploy/nginx/ink-memory-admin.conf.template)。`docker/` 仅用于明确请求的容器验证，不参与本流程。

## 发布前核对

构建前必须确认物理可用内存、有效 cgroup 限额、Node 实际堆选项、所有 worker 预算及原完整制品。512 MiB 堆与 900 MiB 构建限额属于单次事故参数；检查步骤、失败判断和恢复条件见[专项手册](release-build-memory-and-recovery.md)。容量不足时停止发布，禁止并行构建或反复 restart 重试。

先通过 SSH 确认实际服务进程、服务管理器、源码提交、监听端口和数据库目录，再准备候选代码。不要覆盖其他任务的未提交修改，也不要把过期配置、旧备份或旧数据卷默认为当前数据源。

服务器需要与 `package.json` 匹配的 Node.js 和 `pnpm@9.15.0`，并安装完整依赖：

```bash
pnpm install --frozen-lockfile
```

`local:stable` 使用源码、TypeScript、esbuild 和 tsx，不能使用 `--prod` 安装或用 standalone `server.js` 目录代替完整项目。普通部署不在本机另起服务、不安装本机容器运行时。

服务器禁用 swap 与 zswap，Admin 设置 `MemorySwapMax=0`。构建前核对物理内存与磁盘，资源预算以实际物理容量为准。现有构建配置支持以下显式资源选项：

```bash
export NEXT_BUILD_CPUS=1
export NEXT_WEBPACK_MEMORY_OPTIMIZATIONS=true
```

共享 Next.js 配置显式启用 `experimental.webpackBuildWorker`，使自定义 extension alias 不再关闭独立编译 worker，避免编译进程与后续类型检查叠加占用内存。此方式来自 [Next.js 内存优化说明](https://nextjs.org/docs/app/guides/memory-usage#webpack-build-worker)，保留完整 TypeScript 检查。

这些选项只控制构建资源。Node heap 上限通过 `NODE_OPTIONS` 按物理内存预算设置，并为其他进程和 native 内存预留空间；V8 heap 上限不等于进程总内存。通过 systemd 的物理内存上限、`MemoryHigh` 与 OOM 计数判断资源状态。OOM 后由 systemd 自动重启 Admin，不启用交换作为构建或恢复手段。

## 运行配置与数据

### 外部 PostgreSQL 的发布配置

外部数据库切换采用 `INK_DATABASE_MODE=postgres`，五个角色连接（`DATABASE_URL`、`MIGRATION_DATABASE_URL`、`AUTH_DATABASE_URL`、`ADMIN_CONTROL_DATABASE_URL`、`DREAM_DATA_DATABASE_URL`）必须指向同一目标库，保留各自凭据。服务使用已有 `pnpm run start`，不再进入 embedded supervisor。

root-owned receiver 配置设置 `database_mode=postgres` 和 `database_target`，后者包含 `host`、整数 `port`、`name`、`systemIdentifier` 与 `databaseOid`。从现用库的 `pg_control_system()` 和 `pg_database` 读取身份并在迁移核验后登记，不重新生成数据库身份。接收器通过原 migration credential 做只读身份核对；缺少身份、权限或五个角色目标不一致时停止发布。

2026-11-14 服务器直连公网健康 URL 出现超时，既有 `127.0.0.1:17892` 出口访问相同 HTTPS URL 返回 200。已为专用发布 key 的固定 command 前置 `HTTPS_PROXY` 与回环 `NO_PROXY`，仅作用于接收器进程；原 `restrict`、固定 Python 入口、证书校验、健康 URL 与期限均保留。应用 systemd 环境和模型网络策略没有随之切换。具体证据见[外部 PostgreSQL 迁移记录](verification/external-postgresql-cutover-20261114.md)。

GitHub `admin-production` 环境变量 `ADMIN_DATABASE_MODE` 与服务器模式保持一致；未设置时沿用 `embedded-postgres`。工作流在 `preflight` 和 `deploy` 中传递期望模式，服务器配置仍拥有实际拓扑与启动方式，工作流变量不能自行切换数据库。必须先安装匹配的 root receiver，再运行带模式断言的新工作流。普通发布与应用回滚保持同一外部数据库，只检查 migration，不执行 DDL 或恢复旧源库。以下内嵌部署说明保留给仍明确配置为 `embedded-postgres` 的实例。

运行配置保存在项目根目录的 `.env.local`，权限为 `0600`，归运行服务账户所有。沿用与现有数据匹配的密钥、OAuth 注册、Gateway binding 和业务策略，不能通过重新生成配置替换已有加密密钥。

以下为明确使用内嵌拓扑的实例配置；当前外部模式按上节核对，不启动旧源库：

- `INK_DATABASE_MODE=embedded-postgres`，`RUN_DB_MIGRATIONS=false`。
- `EMBEDDED_POSTGRES_DATA_DIR` 是明确的持久化目录，由服务账户拥有，权限为 `0700`。
- `DATABASE_URL`、`MIGRATION_DATABASE_URL` 和三个受限角色连接指向同一个目标数据库及端口，各角色凭据仍保持独立。
- issuer、trusted origins、service callbacks 与实际 Admin/Dream 公网入口一致，保留仍在使用的现有客户端注册。
- `FILE_STORAGE_TYPE=disabled`；Artifact 和 Reflections 的目录合同保持一致，已有绝对路径不能被随意重写。

普通 dotenv 中含 JSON，不要把 `.env.local` 当 shell 脚本 `source`。Next.js 与数据库 package 使用已有配置加载路径；独立维护命令可使用支持 `--env-file` 的 Node.js 显式加载文件，secret 不进入命令行参数或日志。

原生 `next start` 从 `PORT` 读取端口，不依靠 `HOSTNAME` 环境变量限制监听地址；内嵌 PostgreSQL 当前默认监听所有接口。以实际监听结果和服务器防火墙、安全组保护应用及数据库端口，只将 nginx 入口对外开放。

### 迁入现用数据

数据迁移必须有明确授权，并先确认现用源库及其配置。切换前停止源写入，导出最终一致快照；若源服务重新启动，先前快照不能直接作为最终切换数据。

使用 PostgreSQL 兼容客户端导出完整数据库、角色和权限，并校验备份摘要。`--no-owner` 只在确认所有对象仍属于同一数据库所有者时使用；不能用 `--no-privileges` 丢弃受限角色的对象或数据库级授权。备份、SQL、密码哈希和正文保持私有，不在控制台打印。

只向明确命名、验证为空的新目标恢复。保留源数据和旧目标，不覆盖未知数据库，不以空库初始化代替恢复。Artifact 复制保持相对目录和已有路径合同，向 Admin Reader 提供只读挂载；跨主机部署还需确认 Dream 后续产物的共享方式，单次复制不会形成持续共享。

恢复后在应用启动前比对表行数、schema、索引、约束、角色、对象所有者、权限和 Drizzle receipt。只有迁移历史确有缺项时，才按已授权发布步骤运行现有前向迁移编排；启动命令不执行 DDL。

权限核对应比较实际授权。`pg_dump` 可能将冗余的所有者 ACL 还原成 `NULL` 默认 ACL；按 PostgreSQL [`acldefault`](https://www.postgresql.org/docs/18/functions-info.html) 展开后，逐项比较授权者、被授权者、权限和 grant option，同时独立比较对象所有者与数据库级授权。不要因原始 ACL 表示不同而补授额外权限。

## 启动与进程托管

当前ECS的外部模式由原Admin systemd服务执行`pnpm run start`，数据库生命周期由内网目标主机的独立服务负责。停止或回滚应用不会关闭或替换现用数据库。以下`local:stable`与supervisor说明仅用于明确授权的内嵌源码实例。

以专用非 root 服务账户，在确认的项目根目录执行：

```bash
pnpm local:stable
```

该入口先构建，再启动 PostgreSQL 和 `next start`。代码变化后重新执行同一入口生成新构建。不要同时启动第二个 supervisor 争用同一数据库目录。

正式运行使用服务器已有进程管理器托管，设置实际的项目目录、服务账户、`PORT`、资源配置和持久日志。systemd 的 `WorkingDirectory` 必须为完整项目目录，`ExecStart` 指向实际 pnpm 绝对路径；源码构建入口为 `local:stable`，已构建运行及故障恢复入口为 `run start:embedded`。入口切换按专项手册保留完整依赖和原配置，停止时管理整个进程组。配置只由原有 dotenv 路径读取，不把 `.env.local` 直接放入 shell 启动器。

本次 `ink-memory-admin.service`、出口服务、防火墙服务及 drop-in 的完整创建配置，见[服务手册的 ECS 创建章节](deploy-services.md#ecs-首次创建与配置记录)。已有服务的日志、发布目录切换、回滚与 `start-limit-hit` 处理，见[日常使用与维护](deploy-services.md#ecs-日常使用与维护)。

发布前记录原服务和日志归属。构建、恢复或启动失败时，只处理本轮明确拥有的进程；不能清理别人的服务或源数据库。`local:stable` 中断后须确认 PostgreSQL 正常关闭。

## nginx 与验证

按实际域名、绑定地址、端口和转发协议渲染[Admin nginx 模板](../deploy/nginx/ink-memory-admin.conf.template)，放入 nginx 的 HTTP include（如 `sites-available`/`sites-enabled`）。`__ADMIN_FORWARDED_PROTO__` 在本次上游终止 TLS 的拓扑中使用 `https`；由 nginx 自身终止 TLS 时可使用 `$scheme`。模板包含独立的 WebSocket upgrade map，并对 Google callback 关闭携带授权码的请求日志与 upstream 重试。

公网主机配置为 `/etc/nginx/sites-available/ink-memory-admin`，上游为 `http://172.24.244.97:3000`。先保留现有 Admin 配置，确认候选应用和最终源数据通过验证，再执行 `nginx -t` 并平滑 reload。只修改文件而未 reload 时，现有 worker 仍使用旧配置，不能据此宣称公网已切换。

先验证数据库身份与完整迁移记录，再依次检查内网机回环、公网机的直连上游与 Nginx、外部 HTTPS 入口。

```bash
# 内网机
curl -fsS --noproxy '*' http://127.0.0.1:3000/admin/login >/dev/null
# 公网机
curl -fsS --noproxy '*' http://172.24.244.97:3000/admin/login >/dev/null
curl -fsS --noproxy '*' --resolve ink-admin.suoxya.com:443:127.0.0.1 https://ink-admin.suoxya.com/admin/login >/dev/null
# 外部客户端
curl -fsS https://ink-admin.suoxya.com/admin/login >/dev/null
```

登录页返回 `200` 只证明路由可达。还要用既有受限角色验证数据库访问，并按当前业务范围验证认证和受保护能力。最终回执记录源码提交、启动命令、运行身份、服务状态、数据校验和各验证命令的退出码；文档更新本身不代表远端已经部署完成。

## 本次 ECS 的服务拓扑与维护

下表及本节旧配置保留 2026-11-14 的迁移背景。现行发布按页首拓扑执行，勿将旧端口、资源上限或服务归属用于当前实例。

| 项目 | 实际配置 |
| --- | --- |
| Admin 服务 | `39.97.252.88`上的`ink-memory-admin.service`，用户`ink-admin`，执行`/opt/ink-admin-node/bin/pnpm run start` |
| 完整制品 | `/srv/ink-admin-releases/actions-43462851337-7cd999efef57/app`，source `7cd999efef57b97c20723e56427e8cda677762d0` |
| PostgreSQL | `172.24.244.97:54329`，`ink-memory-postgresql.service`，用户`ink-postgres`，数据目录`/var/lib/ink-memory-postgresql/data-20261114` |
| 历史源库 | 迁移时保留的 `/var/lib/ink-memory-admin/postgres` 已于 2026-12-31 归档并移除 |
| Admin 监听 | 端口 `3000`，主机防火墙拒绝来自非回环接口的 `3000`、`54329` 访问 |
| nginx | `/etc/nginx/sites-available/ink-memory-admin` → `http://127.0.0.1:3000` |
| Artifact 数据目录 | `/var/lib/ink-memory-admin/artifacts`，只读 bind 到数据库已有的 workspace 绝对路径；持续存储接入仍有临时依赖 |
| 指定域名出口 | `ink-admin-egress.service`，Tinyproxy监听`127.0.0.1:17891`；指定域名经ECS本机既有Docker NAT代理`127.0.0.1:17892`转发，见2026-11-08出口回执 |
| 当前资源配置 | 1 worker、原有 2048 MiB V8 heap 上限、1328 MiB 物理内存上限；`MemorySwapMax=0`，主机 swap / zswap 均关闭 |

实际资源限制通过 `systemctl show ink-memory-admin.service` 核对，包括 `/etc/systemd/system.control/` 中的资源覆盖项。2026-10-31 已从 fstab 移除 `/swapfile` 条目，屏蔽 `swapfile.swap`，将 tmpfiles 的 zswap 开机设置改为 `N`，并将 `vm.swappiness` 设为 `0`。`swappiness=0` 本身不等于禁用交换，必须同时确认 `swapon --show` 为空、`SwapTotal=0` 和服务 `MemorySwapMax=0`。

Linux 上沿用的 `/Users/dmeck/project/ink-dream-memory/backend/data/agent-workspace` 是 ECS 内已有的只读挂载别名，用于兼容数据库中的历史路径，不要求在该目录部署 Dream。调整路径前必须处理现有数据绑定，不能只改 unit 中的目录。

2026-11-14 的旧拓扑通过 Tinyproxy 按域名分流。现行部署使用页首的统一私网代理。创建配置见[服务手册](deploy-services.md#4-创建指定域名的出口服务)，其中上游占位符必须先替换为已验证的线上配置。

应用使用`OOMPolicy=stop`与`Restart=on-failure`：发生OOM时停止服务进程组，10秒后以现用`pnpm run start`重启Admin；`StartLimitIntervalSec=0`取消原启动次数限制。当前ECS重启不构建，也不启动旧源库。出口使用`Restart=always`，5分钟内最多启动三次。实际观察到出口重载会正常退出，因此依靠托管策略重新拉起；修改后核对监听端口与连通性。应用通过`Wants`启动出口服务，出口故障不会触发应用重新构建。

Artifact 的持续来源必须符合现有 Reader 的只读目录、版本和 hash 合同。一次迁移复制或周期副本均不能证明生产共享存储已经接通。

应用回滚继续连接内网现用 PostgreSQL。历史归档只保留迁移前的状态，不能替代现用数据库的备份。

服务器上分别检查应用、出口和防火墙服务，再检查 nginx：

```bash
systemctl status ink-memory-admin.service ink-admin-egress.service ink-admin-local-ports.service
journalctl -u ink-memory-admin.service --since '10 minutes ago'
nginx -t
```

日志可能含业务诊断，只在私有终端查看并按范围脱敏。2026-10-31的Docker禁用属于历史状态；2026-11-08已核对Docker正在承载现有NAT出口容器，维护Admin时须保留该出口。旧Admin容器与数据卷不作为当前应用运行入口，也不能以清理构建空间为由删除。

## AutoDL 与可选容器工具

AutoDL/SeetaCloud 的独立平台配置和专用打包流程仍在 [`deploy/autodl-ssh`](../deploy/autodl-ssh/.folder.md)。其端口映射、目录和 standalone 启动器只适用于该平台，不能套用到本次 ECS 的 `pnpm local:stable` 服务。

[`docker/`](../docker/.folder.md) 保留显式容器验证工具。没有明确的容器需求时，不运行 `pnpm docker:*`、Docker Desktop 或旧 Compose 发布命令。


### 公网探测来源

首发Actions的ECS制品激活已成功，GitHub runner的末尾公网GET返回403；Mac同URL返回Cloudflare HTTP200，ECS的curl与Python urllib均取得HTTP200。runner的具体403策略项待核对。当前发布门禁由ECS访问服务端固定`public_health_url`，验证公网DNS／TLS／入口与本机健康；公网检查失败进入原回滚。GitHub runner同URL的结果作为独立网络诊断写入Step Summary，403保持原值。入口WAF、认证和IP策略保持；该探测退出真实账户和模型验收范围。


公网检查期限由服务器`public_health_timeout_seconds`显式配置；本机启动探测沿用原期限。ECS公网GET正常样本约3秒；一次使用5秒期限的preflight未通过，旧日志缺少具体失败分类。该目标配置20秒网络预算；失败日志仅记录异常类型或HTTP状态，URL、响应正文和凭证退出日志。HTTP200门禁、入口策略和失败回滚保持。


## 发布脚本与验证入口

| 对象 | 执行入口与职责 |
| --- | --- |
| 打包 | `scripts/package-admin-release.mjs`；Linux runner完成构建后生成完整制品及SHA清单，Node合同归`pnpm test:config` |
| 接收 | `scripts/admin-action-deploy.py`；root安装版本读取服务端配置，受限key只允许preflight／deploy |
| 接收器合同 | `pnpm test:release-receiver`；根package脚本调用同一Python unittest，PR／push CI和手动发布均准备Python3.12并执行 |
| 日常发布 | GitHub的Run workflow；仅main，`admin-production`及专用key按本指南管理 |
| root receiver维护 | 单独核对已安装摘要、root配置／备份、原子替换及受限preflight；应用发布保留已安装接收器 |

2026-11-08验证回执：接收器15项、Node打包3项通过；完整CI及手动发布结果见[本次采用记录](verification/chat-continuation-20261108.md)。服务器receiver、工作流、测试入口、服务手册和跨仓库索引作为同一发布合同维护。更新对应文件时同步文件头和目录合同，验收回执按实际source／BUILD_ID／run登记。

## 失败后重试与恢复

| 停止位置 | 核对与后续操作 |
| --- | --- |
| build未完成 | 保留当前服务；修正源码后新建Run workflow，保持完整类型检查与锁定依赖 |
| preflight失败，Publish未开始且本轮候选目录未创建 | 核对具体错误并修正条件后，可对同次运行使用Re-run failed jobs复用已验证build；不变条件下停止重复尝试 |
| Publish已开始、候选目录已创建或已回滚 | 保留候选、原制品与回执；修正条件后新建Run workflow获得新run ID；禁止清空原release以绕过目录冲突 |
| 原服务恢复未通过 | 停止发布并按[服务手册](deploy-services.md)定位；沿原systemd与已验证制品恢复，保留数据库和私有配置 |
| runner独立公网诊断为403／transport_error | 保留实际诊断结果；ECS固定公网门禁与本机健康按原规则执行，具体入口策略／网络原因单列核实 |

前向schema迁移独立于应用重试。0086已登记的SQL、journal、snapshot及capability保持字节；重试发布只检查既有迁移，不执行DDL或旧备份恢复。

## 按次发布期限

手动Run workflow提供`deploy_timeout_minutes`，默认20分钟，可按本次制品大小和已测传输速率选择40、60或90分钟。`deploy` job仅采用这四项预算，其他输入沿默认20分钟。构建35分钟及原worker/堆预算保持；ECS沿原receiver、摘要/迁移检查、启动和恢复流程。

2026-11-12分享制品约312MB，首轮上传约180KB/s，预计传输超出20分钟。该次上传在服务切换前取消，原服务继续运行；重试显式选择40分钟。该选项属于本次发布预算，默认值继续为20分钟。

第二轮312MB上传实测约90KB/s，预计接近一小时，40分钟预算不足；服务切换前取消后，下一轮显式选择90分钟，覆盖本次传输与原启动/健康检查。

本轮90分钟发布预算的run43175197174于2026-11-12完成部署，具体版本、迁移与接口证据见[外部分享发布记录](verification/external-share-release-20261112.md)。
