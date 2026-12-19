// [Sync] 2026-12-19: append bounded chat search after the frozen Registry301 prefix.
// [Sync] 2026-11-12: append external-share operations gated by the exact additive capability.
import {externalShareOperations, externalShareRequirement} from './externalShareDto';
// [Sync] 2026-11-04: append continuation descriptors after frozen operations.
// [Sync] 2026-10-23: append v2 Reflections scope/evidence descriptors; preserve the released registry prefix.
// [Sync] 2026-10-15: append exact memory operations without altering prior descriptors.
// [Sync] 2026-10-15: append v2 classification operations after all frozen descriptors.
// [Sync] 2026-10-14: append read-only analysis history after the entire frozen registry.
// [Sync] 2026-10-10: bind image operation/model ownership and preserve real call identity through original authorization, files and history.
// [Sync] 2026-10-10: register exact image-turn bind/select and original entity-bound receipt recovery.
// [Sync] 2026-10-11: image-turn discovery remains conditional on its published capability and existing identity/domain requirements.
// [Sync] 2026-10-10: separate Image Settings ownership and fail closed on unimplemented Responses images.
// [Sync] 2026-10-07: append scheduled Thread activity after all existing operations, preserving every prior descriptor.
// [Sync] 2026-10-07: append scheduled Chat v2 interval, Editor-target and reconciliation operations while retaining the frozen v1 prefix.
// [Sync] 2026-10-07: append scheduled Chat v3 recurrence, Thread-mode/model snapshot operations after the frozen v1/v2 descriptors.
// [Sync] 2026-10-07: append four Notion execution operations after the frozen existing registry.
// [Sync] 2026-09-28: append once/daily scheduled Chat operations with separate storage and Runtime-source requirements.
// [Sync] 2026-09-27: append Registry199-204 returning-task and result handoff operations.
// [Sync] 2026-09-27: append the task-session links descriptor under the existing v2 capability.
// [Sync] 2026-09-27: append task-session create/get/launch descriptors with exact schema capability.
// [Sync] 2026-09-26: append queue operation descriptors with exact schema capability.
// [Sync] 2026-09-16: append Story Workspace Artifact database ownership as Registry185-191.
// [Sync] 2026-09-16: append service-only builtin reconciliation as Registry183-184.
// [Sync] 2026-09-16: append Deck Plugin control plane as Registry170-174.
// [Sync] 2026-09-16: append auto-repair message settlement as Registry169.
// [Sync] 2026-09-16: append Notion connector persistence operations as Registry148-168.
// [Sync] 2026-09-16: append managed-MCP persistence operations as Registry134-147.
// [Sync] 2026-09-16: append actor-scoped launch replay lookup as Registry133.
// [Sync] 2026-09-16: append launch scope/plan/prepare operations as Registry130-132.
// [Sync] 2026-09-16: append Agent-type clear/plan/prepare operations as Registry127-129.
// [Sync] 2026-09-16: append claim-bound confirmation Runtime authority as Registry121.
// [Sync] 2026-10-28: append deck.catalog after the existing operation descriptors.
// [Sync] 2026-11-19: record source-only DTO identifiers alongside registry construction.
// [Input] Named domain input/output DTOs and exact schema requirements.
// [Output] Version/hash descriptors for implemented operations only.
// [Pos] API compatibility registry; independent from the global Drizzle head.
// [Sync] 2026-09-15: append Story Workspace guidance persistence as Registry115.
import { memoryOperations, memoryV2Operations } from "./memoryDto";
import { memorySchemaRequirement, memoryClassificationRequirement } from "./memoryService";
import { createHash } from "node:crypto";
import { z } from "zod";
import { canonicalContractJson } from "./canonicalContractJson";
export { canonicalContractJson } from "./canonicalContractJson";
import { claudeAgentResourcePolicy as policy } from "../../../config/claude-agent-resource-policy";
import { resourcePolicyReadInputDto, resourcePolicyReadOutputDto, resourceObserverPublishInputDto, resourceObserverPublishOutputDto } from "./resourceDto";
import type { SchemaRequirement } from "./database";
import { identitySchemaRequirement, reflectionTaskSchemaRequirements, workflowPreflightExecutionSchemaRequirements, scheduledChatRuntimeSchemaRequirement } from "./schemaRequirements";
import { chatThreadOperationContracts, chatContinuationContracts } from "./chatThreadDto";
import { chatContinuationSchemaRequirement, chatThreadSchemaRequirements, chatInputQueueSchemaRequirement, chatTaskSessionSchemaRequirement, chatTaskResultSchemaRequirement } from "./chatThreadService";
import { taskSessionResultContracts } from "./taskSessionResultDto";
import { runtimeDelegationSchemaRequirement, runtimePurposeSchemaRequirement } from "./schemaRequirements";
import { userProfileInputDto, userProfileOutputDto } from "./userProfileDto";
import { editorSessionOperationContracts } from "./editorSessionDto";
import { workflowContextOperationContracts } from "./workflowContextDto";
import { dreamUnifiedSchemaRequirement } from "./chatThreadService";
import { deckVoiceOperationContracts } from "./deckVoiceDto";
import { deckVoiceSchemaRequirements } from "./deckVoiceService";
import { userMessageOperationContracts } from "./userMessageDto";
import { workflowRunOperationContracts } from "./workflowRunDto";
import { workflowRunCommandOperationContracts } from "./workflowRunCommandDto";
import { workflowRunCommandSchemaRequirements } from "./workflowRunCommandService";
import { deckRuntimeDataOperationContracts } from "./deckRuntimeDataDto";
import { deckRuntimeDataSchemaRequirements } from "./deckRuntimeDataService";
import { workflowPreflightOperationContracts } from "./workflowPreflightDto";
import { userPreferencesOperationContracts } from "./userPreferencesDto";
import { userPreferencesSchemaRequirements } from "./userPreferencesService";
import { socialFriendshipOperationContracts } from "./socialFriendshipDto";
import { socialFriendshipSchemaRequirements } from "./socialFriendshipService";
import { workflowPreflightExecutionOperationContracts } from "./workflowPreflightExecutionDto";
import { workflowRunCreationOperationContracts } from "./workflowRunCreationDto";
import { workflowRunCreationSchemaRequirements } from "./workflowRunCreationService";
import { dreamLaunchReplayOperationContracts, dreamLaunchSourceOperationContracts } from "./dreamLaunchSourceDto";
import { dreamLaunchDispatchOperationContracts } from "./dreamLaunchDispatchDto";
import { workspaceDefaultOperationContracts } from "./workspaceDefaultDto";
import { dreamLaunchFailureOperationContracts } from "./dreamLaunchFailureDto";
import { userSystemConfigOperationContracts, userImageModelOperationContracts } from "./userSystemConfigDto";
import { imageTurnOperationContracts } from "./imageTurnDto";
import { imageTurnSchemaRequirements } from "./imageTurnService";
import { userSystemConfigSchemaRequirements } from "./userSystemConfigService";
import { threadSystemConfigOperationContracts } from "./threadSystemConfigDto";
import { threadSystemConfigSchemaRequirements } from "./threadSystemConfigService";
import { reflectionsSectionConfigOperationContracts } from "./reflectionsSectionConfigDto";
import { reflectionHistoryOperations } from "./reflectionHistoryDto";
import { reflectionAnalysisContentOperations } from "./reflectionAnalysisContentDto";
import { reflectionAnalysisSchemaRequirement } from "./schemaRequirements";
// [Sync] 2026-10-13: append content operations without changing existing registry positions.
import { reflectionTaskOperationContracts } from "./reflectionTaskDto";
import { localDataImportOperationContracts } from "./localDataImportDto";
import { localDataImportSchemaRequirements } from "./localDataImportService";
import { pictureHistoryOperationContracts } from "./pictureHistoryDto";
import { pictureHistorySchemaRequirements } from "./pictureHistoryService";
import { deckDefaultPluginResolveOperationContracts } from "./deckDefaultPluginResolveDto";
import { deckDefaultPluginResolveSchemaRequirements } from "./deckDefaultPluginResolveService";
import { deckChatContextOperationContracts } from "./deckChatContextDto";
import { deckChatContextSchemaRequirements } from "./deckChatContextService";
import { deckWorkspacePluginsOperationContracts } from "./deckWorkspacePluginsDto";
import { deckWorkspacePluginsSchemaRequirements } from "./deckWorkspacePluginsService";
import { workflowManagedMcpScopeOperationContracts } from "./workflowManagedMcpScopeDto";
import { workflowManagedMcpScopeSchemaRequirements } from "./workflowManagedMcpScopeService";
import { workflowRuntimeActivationOperationContracts } from "./workflowRuntimeActivationDto";
import { workflowRuntimeActivationSchemaRequirements } from "./workflowRuntimeActivationService";
import { storyWorkspaceOutputOperationContracts } from "./storyWorkspaceOutputDto";
import { storyWorkspaceOutputSchemaRequirements } from "./storyWorkspaceOutputService";
import { storyWorkspaceReviewOperationContracts } from "./storyWorkspaceReviewDto";
import { storyWorkspaceReviewSchemaRequirements } from "./storyWorkspaceReviewService";
import { storyWorkspaceCatalogOperationContracts } from "./storyWorkspaceCatalogDto";
import { storyWorkspaceCatalogSchemaRequirements } from "./storyWorkspaceCatalogService";
import { storyWorkspaceGuidanceOperationContracts } from "./storyWorkspaceGuidanceDto";
import { storyWorkspaceGuidanceSchemaRequirements } from "./storyWorkspaceGuidanceService";
import { storyWorkspaceConfirmationOperationContracts } from "./storyWorkspaceConfirmationDto";
import { storyWorkspaceConfirmationRequirements } from "./storyWorkspaceConfirmationService";
import { deckPluginBindingOperationContracts } from "./deckPluginBindingDto";
import { deckPluginBindingSchemaRequirements } from "./deckPluginBindingService";
import { managedMcpOperationContracts } from "./managedMcpDto";
import { managedMcpSchemaRequirements } from "./managedMcpService";
import { notionConnectorOperationContracts } from "./notionConnectorDto";
import { notionSyncRunOperationContracts } from "./notionSyncRunDto";
import { notionSyncOwnershipRequirement } from "./notionConnectorService";
import { notionConnectorSchemaRequirements } from "./notionConnectorService";
import { dreamAutoRepairOperationContracts } from "./dreamAutoRepairDto";
import { dreamAutoRepairSchemaRequirements } from "./dreamAutoRepairService";
import { deckPluginControlOperationContracts } from "./deckPluginControlDto";
import { deckPluginControlSchemaRequirements } from "./deckPluginControlService";
import { claudePluginOperationContracts } from "./claudePluginDataDto";
import { claudePluginDataSchemaRequirements } from "./claudePluginDataService";
import { storyWorkspaceArtifactOperationContracts } from "./storyWorkspaceArtifactDto";
import { storyWorkspaceArtifactSchemaRequirements } from "./storyWorkspaceArtifactService";
import { chatScheduledTaskOperationContracts, chatScheduledTaskV2OperationContracts, chatScheduledTaskV3OperationContracts,
  scheduledTaskThreadInputDto, scheduledTaskThreadResultDto, scheduledTaskThreadV3ResultDto } from "./chatScheduledTaskDto";
import { chatScheduledTaskSchemaRequirements, chatScheduledTaskV2SchemaRequirements, chatScheduledTaskV3SchemaRequirements } from "./chatScheduledTaskService";
import { reflectionNotionScopeOperations } from "./reflectionNotionScopeDto";
const operationTraces = new Map<string, { operation: string; dtoName: string; dtoFile: string }>();

export function getDreamOperationTrace(operation: string) {
  return operationTraces.get(operation);
}

function inputSource(file: string, symbol: string, operation?: string) {
  return {
    dtoName: operation ? `${symbol}[${JSON.stringify(operation)}].input` : symbol,
    dtoFile: `app/lib/dream/${file}.ts`,
  };
}

function descriptor(source: ReturnType<typeof inputSource>, name: string, kind: "read" | "write", backgroundScope: string | null, input: z.ZodType, output: z.ZodType, requirements: readonly SchemaRequirement[], userScope: string | null = null) {
  const contract = { name, input_schema_version: 1 as const, output_schema_version: 1 as const, input: z.toJSONSchema(input, { io: "input" }), output: z.toJSONSchema(output, { io: "output" }) };
  operationTraces.set(name, { operation: name, ...source });
  return { contract, requirements, capability: { name, kind, user_scope: userScope, background_scope: backgroundScope, input_schema_version: 1 as const, output_schema_version: 1 as const, contract_sha256: createHash("sha256").update(canonicalContractJson(contract)).digest("hex") } };
}
export const dreamOperations = [
  descriptor(inputSource("resourceDto", "resourcePolicyReadInputDto"), "resource-policy.read", "read", "resource-policy:read", resourcePolicyReadInputDto, resourcePolicyReadOutputDto, [policy.observer, policy.claudeCodeRuntime]),
  descriptor(inputSource("resourceDto", "resourceObserverPublishInputDto"), "resource-observer.publish", "write", "resource-observer:write", resourceObserverPublishInputDto, resourceObserverPublishOutputDto, [policy.observer, identitySchemaRequirement]),
  ...Object.entries(chatThreadOperationContracts).filter(([name]) => name !== "chat-thread.search-page" && !Object.hasOwn(chatContinuationContracts, name) && !name.startsWith("chat-input.") && !name.startsWith("task-session.")).map(([name, operation]) => descriptor(inputSource("chatThreadDto", "chatThreadOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...chatThreadSchemaRequirements], operation.kind === "read" ? "dream:read" : "dream:write")),
  descriptor(inputSource("userProfileDto", "userProfileInputDto"), "user-profile.current", "read", null, userProfileInputDto, userProfileOutputDto, [identitySchemaRequirement], "dream:read"),
  ...Object.entries(editorSessionOperationContracts).map(([name, operation]) => descriptor(inputSource("editorSessionDto", "editorSessionOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, runtimePurposeSchemaRequirement], operation.userScope)),
  ...Object.entries(workflowContextOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowContextDto", "workflowContextOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(deckVoiceOperationContracts).filter(([name]) => name !== "deck.catalog").map(([name, operation]) => descriptor(inputSource("deckVoiceDto", "deckVoiceOperationContracts", name), name, operation.kind === "read" ? "read" : "write", null, operation.input, operation.output, [identitySchemaRequirement, ...deckVoiceSchemaRequirements], operation.kind === "read" ? "dream:read" : "dream:write")),
  ...Object.entries(userMessageOperationContracts).map(([name, operation]) => descriptor(inputSource("userMessageDto", "userMessageOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(workflowRunOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowRunDto", "workflowRunOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(workflowRunCommandOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowRunCommandDto", "workflowRunCommandOperationContracts", name), name, operation.kind, null, operation.input, operation.output, workflowRunCommandSchemaRequirements(name as keyof typeof workflowRunCommandOperationContracts), operation.userScope)),
  ...Object.entries(deckRuntimeDataOperationContracts).map(([name, operation]) => descriptor(inputSource("deckRuntimeDataDto", "deckRuntimeDataOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...deckRuntimeDataSchemaRequirements], operation.userScope)),
  ...Object.entries(workflowPreflightOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowPreflightDto", "workflowPreflightOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(userPreferencesOperationContracts).map(([name, operation]) => descriptor(inputSource("userPreferencesDto", "userPreferencesOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...userPreferencesSchemaRequirements], operation.userScope)),
  ...Object.entries(socialFriendshipOperationContracts).map(([name, operation]) => descriptor(inputSource("socialFriendshipDto", "socialFriendshipOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...socialFriendshipSchemaRequirements], operation.userScope)),
  ...Object.entries(workflowPreflightExecutionOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowPreflightExecutionDto", "workflowPreflightExecutionOperationContracts", name), name, operation.kind, null, operation.input, operation.output, workflowPreflightExecutionSchemaRequirements, operation.userScope)),
  ...Object.entries(workflowRunCreationOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowRunCreationDto", "workflowRunCreationOperationContracts", name), name, operation.kind, null, operation.input, operation.output, workflowRunCreationSchemaRequirements, operation.userScope)),
  ...Object.entries(dreamLaunchSourceOperationContracts).map(([name, operation]) => descriptor(inputSource("dreamLaunchSourceDto", "dreamLaunchSourceOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(dreamLaunchDispatchOperationContracts).map(([name, operation]) => descriptor(inputSource("dreamLaunchDispatchDto", "dreamLaunchDispatchOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(workspaceDefaultOperationContracts).map(([name, operation]) => descriptor(inputSource("workspaceDefaultDto", "workspaceDefaultOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(dreamLaunchFailureOperationContracts).map(([name, operation]) => descriptor(inputSource("dreamLaunchFailureDto", "dreamLaunchFailureOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(userSystemConfigOperationContracts).map(([name, operation]) => descriptor(inputSource("userSystemConfigDto", "userSystemConfigOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...userSystemConfigSchemaRequirements], operation.userScope)),
  ...Object.entries(threadSystemConfigOperationContracts).map(([name, operation]) => descriptor(inputSource("threadSystemConfigDto", "threadSystemConfigOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...threadSystemConfigSchemaRequirements], operation.userScope)),
  ...Object.entries(reflectionsSectionConfigOperationContracts).map(([name, operation]) => descriptor(inputSource("reflectionsSectionConfigDto", "reflectionsSectionConfigOperationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope)),
  ...Object.entries(reflectionTaskOperationContracts).map(([name, operation]) => descriptor(inputSource("reflectionTaskDto", "reflectionTaskOperationContracts", name),
    name,
    operation.kind,
    operation.audience === "background" ? operation.backgroundScope : null,
    operation.input,
    operation.output,
    [identitySchemaRequirement, ...reflectionTaskSchemaRequirements],
    operation.audience === "oauth" ? operation.userScope : null,
  )),
  ...Object.entries(localDataImportOperationContracts).map(([name, operation]) => descriptor(inputSource("localDataImportDto", "localDataImportOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...localDataImportSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(pictureHistoryOperationContracts).map(([name, operation]) => descriptor(inputSource("pictureHistoryDto", "pictureHistoryOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...pictureHistorySchemaRequirements], operation.userScope,
  )),
  ...Object.entries(deckDefaultPluginResolveOperationContracts).map(([name, operation]) => descriptor(inputSource("deckDefaultPluginResolveDto", "deckDefaultPluginResolveOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...deckDefaultPluginResolveSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(deckChatContextOperationContracts).map(([name, operation]) => descriptor(inputSource("deckChatContextDto", "deckChatContextOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...deckChatContextSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(deckWorkspacePluginsOperationContracts).map(([name, operation]) => descriptor(inputSource("deckWorkspacePluginsDto", "deckWorkspacePluginsOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...deckWorkspacePluginsSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(workflowManagedMcpScopeOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowManagedMcpScopeDto", "workflowManagedMcpScopeOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...workflowManagedMcpScopeSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(workflowRuntimeActivationOperationContracts).map(([name, operation]) => descriptor(inputSource("workflowRuntimeActivationDto", "workflowRuntimeActivationOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...workflowRuntimeActivationSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(storyWorkspaceOutputOperationContracts).map(([name, operation]) => descriptor(inputSource("storyWorkspaceOutputDto", "storyWorkspaceOutputOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...storyWorkspaceOutputSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(storyWorkspaceReviewOperationContracts).map(([name, operation]) => descriptor(inputSource("storyWorkspaceReviewDto", "storyWorkspaceReviewOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...storyWorkspaceReviewSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(storyWorkspaceCatalogOperationContracts).map(([name, operation]) => descriptor(inputSource("storyWorkspaceCatalogDto", "storyWorkspaceCatalogOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...storyWorkspaceCatalogSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(storyWorkspaceGuidanceOperationContracts).map(([name, operation]) => descriptor(inputSource("storyWorkspaceGuidanceDto", "storyWorkspaceGuidanceOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...storyWorkspaceGuidanceSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(storyWorkspaceConfirmationOperationContracts).map(([name, operation]) => descriptor(inputSource("storyWorkspaceConfirmationDto", "storyWorkspaceConfirmationOperationContracts", name),
    name,
    operation.kind,
    operation.audience === "background" ? operation.backgroundScope : null,
    operation.input,
    operation.output,
    [identitySchemaRequirement, ...storyWorkspaceConfirmationRequirements(name as keyof typeof storyWorkspaceConfirmationOperationContracts)],
    operation.audience === "oauth" ? operation.userScope : null,
  )),
  ...Object.entries(deckPluginBindingOperationContracts).map(([name, operation]) => descriptor(inputSource("deckPluginBindingDto", "deckPluginBindingOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...deckPluginBindingSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(dreamLaunchReplayOperationContracts).map(([name, operation]) => descriptor(inputSource("dreamLaunchSourceDto", "dreamLaunchReplayOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, dreamUnifiedSchemaRequirement], operation.userScope,
  )),
  ...Object.entries(managedMcpOperationContracts).map(([name, operation]) => descriptor(inputSource("managedMcpDto", "managedMcpOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...managedMcpSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(notionConnectorOperationContracts).map(([name, operation]) => descriptor(inputSource("notionConnectorDto", "notionConnectorOperationContracts", name),
    name,
    operation.kind,
    operation.audience === "background" ? operation.backgroundScope : null,
    operation.input,
    operation.output,
    [identitySchemaRequirement, ...notionConnectorSchemaRequirements],
    operation.audience === "user" ? operation.userScope : null,
  )),
  ...Object.entries(dreamAutoRepairOperationContracts).map(([name, operation]) => descriptor(inputSource("dreamAutoRepairDto", "dreamAutoRepairOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...dreamAutoRepairSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(deckPluginControlOperationContracts).map(([name, operation]) => descriptor(inputSource("deckPluginControlDto", "deckPluginControlOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...deckPluginControlSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(claudePluginOperationContracts).map(([name, operation]) => descriptor(inputSource("claudePluginDataDto", "claudePluginOperationContracts", name),
    name, operation.kind, operation.backgroundScope, operation.input, operation.output,
    [identitySchemaRequirement, ...claudePluginDataSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(storyWorkspaceArtifactOperationContracts).map(([name, operation]) => descriptor(inputSource("storyWorkspaceArtifactDto", "storyWorkspaceArtifactOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...storyWorkspaceArtifactSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(chatThreadOperationContracts).filter(([name]) => !Object.hasOwn(chatContinuationContracts, name) && (name.startsWith("chat-input.") || name.startsWith("task-session."))).map(([name, operation]) => descriptor(inputSource("chatThreadDto", "chatThreadOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...chatThreadSchemaRequirements, ...(name.startsWith("chat-input.") ? [chatInputQueueSchemaRequirement] : [chatTaskSessionSchemaRequirement, chatInputQueueSchemaRequirement]), ...(name === "task-session.create-returning" ? [chatTaskResultSchemaRequirement] : [])],
    operation.kind === "read" ? "dream:read" : "dream:write",
  )),
  ...Object.entries(taskSessionResultContracts).map(([name, operation]) => descriptor(inputSource("taskSessionResultDto", "taskSessionResultContracts", name),
    name, operation.kind, operation.backgroundScope, operation.input, operation.output,
    [identitySchemaRequirement, ...chatThreadSchemaRequirements, chatTaskSessionSchemaRequirement,
      chatTaskResultSchemaRequirement, ...(operation.audience === "background" ? [runtimeDelegationSchemaRequirement, runtimePurposeSchemaRequirement] : [])],
    operation.userScope,
  )),
  ...Object.entries(chatScheduledTaskOperationContracts).map(([name, operation]) => descriptor(inputSource("chatScheduledTaskDto", "chatScheduledTaskOperationContracts", name),
    name, operation.kind, operation.audience === "background" ? operation.backgroundScope : null,
    operation.input, operation.output, [identitySchemaRequirement, ...chatScheduledTaskSchemaRequirements,
      ...(operation.audience === "background" ? [scheduledChatRuntimeSchemaRequirement] : [])],
    operation.audience === "user" ? operation.userScope : null,
  )),
  ...Object.entries(chatScheduledTaskV2OperationContracts).filter(([name]) => name !== "scheduled-task.v2.thread").map(([name, operation]) => descriptor(inputSource("chatScheduledTaskDto", "chatScheduledTaskV2OperationContracts", name),
    name, operation.kind, operation.audience === "background" ? operation.backgroundScope : null,
    operation.input, operation.output, [identitySchemaRequirement, ...chatScheduledTaskV2SchemaRequirements,
      ...(operation.audience === "background" ? [scheduledChatRuntimeSchemaRequirement] : [])],
    operation.audience === "user" ? operation.userScope : null,
  )),
  ...Object.entries(chatScheduledTaskV3OperationContracts).filter(([name]) => name !== "scheduled-task.v3.thread").map(([name, operation]) => descriptor(inputSource("chatScheduledTaskDto", "chatScheduledTaskV3OperationContracts", name),
    name, operation.kind, operation.audience === "background" ? operation.backgroundScope : null,
    operation.input, operation.output, [identitySchemaRequirement, ...chatScheduledTaskV3SchemaRequirements,
      ...(operation.audience === "background" ? [scheduledChatRuntimeSchemaRequirement] : [])],
    operation.audience === "user" ? operation.userScope : null,
  )),
  ...Object.entries(notionSyncRunOperationContracts).map(([name, operation]) => descriptor(inputSource("notionSyncRunDto", "notionSyncRunOperationContracts", name),
    name, operation.kind, operation.audience === "background" ? operation.backgroundScope : null,
    operation.input, operation.output, [identitySchemaRequirement, ...notionConnectorSchemaRequirements, notionSyncOwnershipRequirement],
    operation.audience === "user" ? operation.userScope : null,
  )),
  descriptor(inputSource("chatScheduledTaskDto", "scheduledTaskThreadInputDto"), "scheduled-task.v2.thread", "read", null, scheduledTaskThreadInputDto, scheduledTaskThreadResultDto,
    [identitySchemaRequirement, ...chatScheduledTaskV2SchemaRequirements], "dream:read"),
  descriptor(inputSource("chatScheduledTaskDto", "scheduledTaskThreadInputDto"), "scheduled-task.v3.thread", "read", null, scheduledTaskThreadInputDto, scheduledTaskThreadV3ResultDto,
    [identitySchemaRequirement, ...chatScheduledTaskV3SchemaRequirements], "dream:read"),
  ...Object.entries(userImageModelOperationContracts).map(([name, operation]) => descriptor(inputSource("userSystemConfigDto", "userImageModelOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...userSystemConfigSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(imageTurnOperationContracts).map(([name, operation]) => descriptor(inputSource("imageTurnDto", "imageTurnOperationContracts", name),
    name, operation.kind, null, operation.input, operation.output, imageTurnSchemaRequirements, operation.userScope,
  )),
  ...Object.entries(reflectionAnalysisContentOperations).map(([name, operation]) => descriptor(inputSource("reflectionAnalysisContentDto", "reflectionAnalysisContentOperations", name),
    name, operation.kind, operation.audience === "background" ? operation.backgroundScope : null,
    operation.input, operation.output, [identitySchemaRequirement, ...reflectionTaskSchemaRequirements, reflectionAnalysisSchemaRequirement],
    operation.audience === "oauth" ? operation.userScope : null,
  )),
  ...Object.entries(reflectionHistoryOperations).map(([name, operation]) => descriptor(inputSource("reflectionHistoryDto", "reflectionHistoryOperations", name),
    name, operation.kind, null, operation.input, operation.output,
    [identitySchemaRequirement, ...reflectionTaskSchemaRequirements], operation.userScope,
  )),
  ...Object.entries(memoryOperations).map(([name, operation]) => descriptor(inputSource("memoryDto", "memoryOperations", name),
    name, operation.kind, operation.backgroundScope, operation.input, operation.output,
    [identitySchemaRequirement, ...reflectionTaskSchemaRequirements, memorySchemaRequirement], operation.userScope,
  )),
  ...Object.entries(memoryV2Operations).map(([name, operation]) => descriptor(inputSource("memoryDto", "memoryV2Operations", name),
    name, operation.kind, operation.backgroundScope, operation.input, operation.output,
    [identitySchemaRequirement, ...reflectionTaskSchemaRequirements, memorySchemaRequirement, memoryClassificationRequirement], operation.userScope,
  )),
  ...Object.entries(reflectionNotionScopeOperations).map(([name, operation]) => descriptor(inputSource("reflectionNotionScopeDto", "reflectionNotionScopeOperations", name),
    name, operation.kind, operation.audience === "background" ? operation.backgroundScope : null,
    operation.input, operation.output, [identitySchemaRequirement, ...reflectionTaskSchemaRequirements, reflectionAnalysisSchemaRequirement],
    operation.audience === "oauth" ? operation.userScope : null,
  )),
  descriptor(inputSource("deckVoiceDto", "deckVoiceOperationContracts", "deck.catalog"), "deck.catalog", "read", null, deckVoiceOperationContracts["deck.catalog"].input, deckVoiceOperationContracts["deck.catalog"].output,
    [identitySchemaRequirement, ...deckVoiceSchemaRequirements], "dream:read"),
  ...Object.entries(chatContinuationContracts).map(([name, operation]) => descriptor(inputSource("chatThreadDto", "chatContinuationContracts", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, ...chatThreadSchemaRequirements, chatInputQueueSchemaRequirement, chatContinuationSchemaRequirement], operation.kind === "read" ? "dream:read" : "dream:write")),
  ...Object.entries(externalShareOperations).map(([name, operation]) => descriptor(inputSource("externalShareDto", "externalShareOperations", name), name, operation.kind, null, operation.input, operation.output, [identitySchemaRequirement, runtimePurposeSchemaRequirement, externalShareRequirement], operation.userScope)),
  descriptor(inputSource("chatThreadDto", "chatThreadOperationContracts", "chat-thread.search-page"),
    "chat-thread.search-page", "read", null, chatThreadOperationContracts["chat-thread.search-page"].input,
    chatThreadOperationContracts["chat-thread.search-page"].output, [identitySchemaRequirement, ...chatThreadSchemaRequirements], "dream:read"),
] as const;
