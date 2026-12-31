<!-- [Sync] 2026-12-31: 更新 Admin 公网代理配置，保留旧版开关回执。 -->
<!-- [Sync] 2026-11-08: 索引价格目录接入ECS现有Docker NAT出口的维护回执。 -->
<!-- [Sync] 2026-11-08: 索引完整手动发布成功回执和原数据保持记录。 -->
<!-- [Sync] 2026-11-08: 索引GitHub手动发布，旧源码构建及恢复记录保留。 -->
<!-- [Sync] 2026-10-25: deployment index points to native pnpm SSH operation. -->
<!-- [Sync] 2026-10-29: index ECS systemd creation and maintenance; keep workstation bridges in historical problem records. -->
<!-- [Sync] 2026-10-10: 同步Dream模型用途、公开能力与历史索引；本轮验证见专项执行记录。 -->
<!-- [Sync] 2026-10-03: Gateway deadlock design now records the implemented per-user transaction gate; no schema or runtime configuration change. -->
<!-- [Sync] 2026-10-02: clarify Gateway sequence transaction boundaries and concurrent execution; remove shared background shading. -->
<!-- [Input] Repository documentation tree and current product/architecture decisions. -->
<!-- [Output] Canonical entry points for current design, architecture, deployment, and verification documents. -->
<!-- [Pos] Root documentation inventory; historical documents are explicitly separated from current contracts. -->
<!-- [Sync] 2026-10-02: index the Gateway deadlock proposal including minimum-lock review and business sequences; minimal correctness implementation and validation are tracked separately. -->
<!-- [Sync] 2026-09-15: index Registry83 after isolated Reflections public/atomic acceptance; consumer remains pending. -->

<!-- [Sync] 2026-11-02: 索引构建内存与发布失败恢复专项手册，原制品恢复沿 start:embedded。 -->
# 文档索引

<!-- [Sync] 2026-11-14: index the staged external PostgreSQL migration and workflow topology receipt. -->

## 当前执行入口

- [监控发布部署要求](observability-deployment-requirements.md)
- [Admin 运维手册：Grafana、Prometheus 与 ARMS（Notion）](https://app.notion.com/p/41830b7547c3810d9056c656f54c35af)

<!-- [Sync] 2026-11-14: index the complete post-migration topology snapshot. -->

- [Admin部署迁移后的完整架构拓扑](architecture/admin-infrastructure-topology-20261114.md)

- [Admin 外部 PostgreSQL 迁移与发布流程调整](verification/external-postgresql-cutover-20261114.md)

- [Admin 公网请求出口](design/model-center-network-proxy.md)
- [历史模型中心 Docker NAT 开关验证](verification/model-center-network-proxy-20261109.md)
- [历史模型中心 Docker NAT 开关发布](verification/model-center-network-proxy-release-20261109.md)

- [Dream 图片模型分工专项执行记录](/Users/dmeck/project/ink-dream-memory/docs/exec/image-model-call-division-20261010.md)
- [Image 模型分工修订前 PRD 原文（历史）](prd/image-model-center/history-20261010-dream-model-division.md)
- [Image 模型分工修订前正式设计原文（历史）](design/image-model-center.history-20261010-dream-model-division.md)

- [Image 模型中心 PRD](prd/image-model-center/README.md)
- [Image 模型中心正式设计](design/image-model-center.md)
- [Image 日志与计费归属修正回执](verification/image-model-center-module-boundaries-20261010.md)
- [Image 职责修正前完整设计（历史）](design/image-model-center.history-20261010-module-boundaries.md)
- [Image 职责修正前完整 PRD（历史）](prd/image-model-center/history-20261010-module-boundaries.md)
- [Image 模型中心更新前完整设计原文（历史）](design/image-model-center.history-20261010.md)
- [Image 模型中心更新前完整 PRD（历史）](prd/image-model-center/history-20261010.md)
- [Image 价格同步增量前完整设计（历史）](design/image-model-center.history-20261010-pricing-sync.md)
- [Image 价格同步增量前完整 PRD（历史）](prd/image-model-center/history-20261010-pricing-sync.md)
- [Image 模型中心源码调查与处理判断](verification/image-model-center-investigation.md)
- [Image 模型中心独立设计评审](verification/image-model-center-design-review.md)
- [Image 模型中心实现与验证回执](verification/image-model-center-implementation.md)
- [Image Provider 简化与价格同步增量回执](verification/image-model-center-pricing-sync-20261010.md)
- [Image 模型中心执行计划](task/image-model-center-plan.md)

- [Gateway 模型服务性能报告（QPS、TPS、TTFT）](verification/gateway-model-service-performance-2026-10-02.md)
- [Gateway 数据库死锁：架构分析与交互方案（设计与最小修复）](architecture/gateway-deadlock-analysis-and-design.md)
- [Gateway 死锁修复与真实模型并发验证](verification/gateway-deadlock-concurrency-2026-10-02.md)
- [Admin / Dream 统一认证与数据访问契约](architecture/admin-dream-auth-data-contract.md)
- [实际数据区域、表归属与角色权限](architecture/admin-dream-data-ownership.md)
- [统一认证架构与登录交互](architecture/auth.md)
- [设备授权交互与状态](architecture/auth-device.md)
- [实际领域操作DTO与hash](architecture/admin-dream-operation-contracts.json)
- [实际Runtime委托DTO与hash](architecture/admin-dream-delegation-contracts.json)
- [实际Preflight原请求三态回执DTO与hash](architecture/admin-dream-workflow-preflight-receipt-contract.json)
- [Dream 全领域实施映射](architecture/admin-dream-domain-implementation-map.md)
- [认证与数据服务验证回执](verification/admin-auth-data-provider-matrix.md)
- [统一认证与数据服务执行计划](task/admin-auth-data-provider-plan.md)

- [Ink Memory Admin PRD v3](prd/ink-memory-admin-prd-v3.md)
- [Ink Memory Admin 全局交互规范 v3](design/refine-admin-ui-v3-interaction-design.md)
- [ink-dream-memory 后续改造总索引](architecture/ink-dream-memory/README.md)
- [ink-dream-memory PostgreSQL 迁移方案](architecture/ink-dream-memory/04-postgresql-migration-plan.md)
- [ink-dream-memory Billing / Subscription / Gateway 架构](architecture/ink-dream-memory/06-billing-subscription-gateway-integration.md)
- [ink-dream-memory 产品交互设计](design/ink-dream-memory/README.md)
- [项目架构设计说明](architecture/项目架构设计说明.md)
- [数据库 Package 与内嵌 PostgreSQL](architecture/database-package-and-embedded-postgresql.md)
- [部署指南：GitHub手动Actions打包与ECS制品发布](deploy.md)
- [手动发布与原数据保持的验证回执](verification/chat-continuation-20261108.md)
- [构建内存与发布失败恢复](release-build-memory-and-recovery.md)
- [Admin 线上服务创建、维护、日志与使用记录](deploy-services.md)
- [价格目录接入ECS现有Docker NAT出口回执](verification/ecs-pricing-catalog-egress-20261108.md)
- [ECS Admin 原生部署与现用数据迁移回执](verification/ecs-admin-native-20261025.md)
- [Admin deck.catalog ECS 发布回执与只读验证](verification/admin-deck-catalog-ecs-20261029.md)
- [Dream Claude Agent 资源 Observer 与 Admin 控制台设计](design/dream-agent-resource-observer-console.md)
- [模型提供方认证能力与凭据生命周期](design/provider-authentication-capability-and-credential-lifecycle.md)

## Dream 当前范围

Dream 主库 43 表与 Notion Connector 5 表的 PostgreSQL 全量迁移、真实订阅展示、计费协作、Gateway 与新推理调用链现为 Planned/Implementation scope；Admin 现有控制面能力须按 Current / Target / Release Gate 逐项补齐。真实第三方支付渠道仍 Deferred，只实现 PaymentAdapter、Webhook 幂等边界与测试环境 Fake Adapter。范围状态以 [Dream 总索引](architecture/ink-dream-memory/README.md) 为准，历史延期决定见 [范围变更入口](architecture/ink-dream-memory/90-deferred-billing-subscription-inference-payment.md)。

## 历史与验证

- [ECS Admin 临时桥接问题与待替换项](verification/ecs-admin-temporary-bridges-20261029.md)

- [Dream 数据接入审计](verification/ink-dream-memory-data-integration-audit.md)
- [Dream PG / Billing / Gateway 处理判断](verification/ink-dream-memory-pg-billing-gateway-treatment-decision.md)
- [Dream 证据与旧文档映射](architecture/ink-dream-memory/91-evidence-and-legacy-map.md)
- [工作日志](verification/ink-memory-admin-correction-worklog.md)

`docs/task`、`docs/exec`、`docs/stage`、`docs/issue` 及已标记 Superseded/Deferred 的旧 Gateway、计费和 Refine 文档只作为历史执行证据，不再代表 Dream 当前范围或实施顺序。
<!-- [Sync] 2026-10-02: index normal Gateway model-service performance with effective QPS, reported TPS and streaming content TTFT. -->
