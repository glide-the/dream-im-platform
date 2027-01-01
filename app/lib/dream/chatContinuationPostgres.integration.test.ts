// [Sync] 2027-01-01: 验证 Dream 首次已保存的派发、错误来源和并发领取。
// [Sync] 2026-11-27: 验证活动授权、过期、并发认领和旧回执拒绝。
// [Input] Explicitly named, migrated and owned disposable PostgreSQL.
// [Output] Production continuation service proofs for origin, owner, snapshot, CAS and no replay.
// [Pos] Provider-free contract; preparation/migration and cleanup belong to the primary harness.
// [Sync] 2026-11-04: concurrent execution ends share one Thread/session and durable query phase.
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {drizzle} from 'drizzle-orm/node-postgres';
import {beforeAll,afterAll,describe,it,expect,vi} from 'vitest';
import {runChatThreadOperation,type ChatThreadActor} from './chatThreadService';
import {continuationSnapshotDto,queueEntryResultDto,threadCreateResultDto} from './chatThreadDto';
import {configuredDeckVoicePolicy} from './deckVoiceService';
import {DeckVoiceRepository} from './deckVoiceRepository';
import {dreamLaunchSourceEnvelope, dreamLaunchSourceIdentity} from './dreamLaunchSourceSemantics';
import {overlayDreamLaunchClaim, overlayDreamLaunchFinish} from './dreamLaunchDispatchCodec';
const url=process.env.CHAT_CONTINUATION_TEST_DATABASE_URL;
const name=url?new URL(url).pathname.slice(1):'';
const enabled=process.env.CHAT_CONTINUATION_TEST_OWNED==='1'&&/^ink_chat_continuation_test_[a-f0-9]+$/.test(name);
describe.skipIf(!enabled)('cross-platform continuation PostgreSQL',()=>{
 const pool=new Pool({connectionString:url,max:8}),db=drizzle(pool);
 const actor:ChatThreadActor={principal:{subject:'continuation-subject',canonical_user_id:'1',client_id:'continuation-fixture',scopes:['dream:read','dream:write'],status:'active'},threadScope:null};
 const call=(operation:Parameters<typeof runChatThreadOperation>[0],input:unknown,who=actor)=>db.transaction(tx=>runChatThreadOperation(operation,input,who,tx));
 beforeAll(async()=>{
  expect((await pool.query('SELECT current_database() AS name')).rows[0].name).toBe(name);
  expect((await pool.query('SELECT count(*)::int AS count FROM users')).rows[0].count).toBe(0);
  await pool.query("INSERT INTO users(id,email,password_hash) VALUES(1,'continuation@example.invalid','fixture'),(2,'other-continuation@example.invalid','fixture')");
 });
 afterAll(async()=>{await pool.end();});
 async function fixture(){
  const created=threadCreateResultDto.parse(await call('chat-thread.create-with-origin',{deck_id:null,voice_id:null,title:'Cross-platform fixture',created_execution_origin:'mobile_ios'}));
  const id=created.thread_id,sid=randomUUID(),mid=randomUUID();
  await call('chat-thread.update-session',{thread_id:id,claude_session_id:sid,agent_contract_version:'v1'});
  const snapshot=continuationSnapshotDto.parse(await call('chat-message.resume-snapshot',{thread_id:id,message_id:mid,dispatch_turn_id:null}));
  const input={thread_id:id,message_id:mid,parts_json:'[{"type":"text","text":"Continue once"}]',metadata_json:null,title_candidate:'Continue once',history_digest:snapshot.history_digest,claude_session_id:sid,owner:randomUUID(),dispatch_turn_id:randomUUID()};
  return {id,sid,snapshot,input};
 }
 it('admits the prewritten Dream launch once, only for its running source and dispatched metadata',async()=>{
  vi.stubEnv('DREAM_DOMAIN_CANONICAL_TIMEOUT_MS','10000');
  try {
   const command={workspace_id:'workspace-1',deck_id:'dream',agent_id:'writer',goal:'雨夜',idempotency_key:randomUUID()};
   const {threadId,messageId,requestFingerprint}=await dreamLaunchSourceIdentity('1',command);
   const source=dreamLaunchSourceEnvelope('1',command,requestFingerprint);
   const context={workflow_run_id:'run_'+'1'.repeat(32),thread_id:threadId,deck_id:command.deck_id,agent_id:command.agent_id,
    deck_plugin_id:'plugin',deck_plugin_version:'1',deck_plugin_binding_id:'binding',binding_revision:1,
    deck_runtime_snapshot_id:'snapshot',runtime_plugin_lock_id:'lock'};
   const claim=await overlayDreamLaunchClaim(source.metadata,{context,claim_id:'dlc_'+'2'.repeat(32),now:new Date().toISOString(),
    project_slug:'proj-12345678',instruction_text:'雨夜\n\n首次 Dream 的最小工作台初始化'});
   const finished=await overlayDreamLaunchFinish(claim.metadata_json,true);
   expect(finished.metadata_json).toEqual(claim.runtime_metadata_json);
   const client=await pool.connect();
   try {
    await client.query('BEGIN');
    // Omit unrelated plugin release records only while seeding this isolated transaction.
    await client.query('SET LOCAL session_replication_role = replica');
    await client.query("INSERT INTO story_workspace_workspaces(id,name,owner_id,settings) VALUES('workspace-1','Writer',1,'{}')");
    await client.query("INSERT INTO chat_thread(id,user_id,title,deck_id,voice_id) VALUES($1,1,$2,'dream','writer')",[threadId,source.title]);
    await client.query("INSERT INTO chat_message(id,thread_id,role,parts,metadata) VALUES($1,$2,'user',$3,$4)",[messageId,threadId,claim.parts_json,claim.metadata_json]);
    await client.query(`INSERT INTO workflow_runs(id,workspace_id,deck_plugin_id,deck_plugin_version,workflow_definition_ref,deck_runtime_snapshot_id,
     status,deck_plugin_manifest_hash,deck_plugin_binding_id,binding_revision,runtime_plugin_lock_id,workflow_preflight_id,source_voice_thread_id,
     source_message_id,idempotency_key,input_hash,semantic_fingerprint,created_by) VALUES
     ($1,'workspace-1','plugin','1','workflow://story','snapshot','running','manifest','binding',1,'lock','preflight',$2,$3,$4,'input','fingerprint','1')`,
     [context.workflow_run_id,threadId,messageId,command.idempotency_key]);
    await client.query('COMMIT');
   } catch(error){await client.query('ROLLBACK');throw error;} finally{client.release();}
   const ids={thread_id:threadId,message_id:messageId};
   const snapshot=continuationSnapshotDto.parse(await call('chat-message.resume-snapshot',{...ids,dispatch_turn_id:null}));
   const input={...ids,parts_json:claim.parts_json,metadata_json:claim.runtime_metadata_json,title_candidate:command.goal,
    history_digest:snapshot.history_digest,claude_session_id:null,owner:randomUUID(),dispatch_turn_id:randomUUID()};
   await expect(call('chat-input.claim-continuation',input)).rejects.toMatchObject({code:'CHAT_MESSAGE_IDENTITY_CONFLICT'});
   const wrongRun=finished.metadata_json.replaceAll(context.workflow_run_id,'run_'+'3'.repeat(32));
   await pool.query('UPDATE chat_message SET metadata=$1 WHERE id=$2',[wrongRun,messageId]);
   await expect(call('chat-input.claim-continuation',{...input,metadata_json:wrongRun})).rejects.toMatchObject({code:'CHAT_CONTINUATION_RESULT_UNKNOWN'});
   await pool.query('UPDATE chat_message SET metadata=$1 WHERE id=$2',[finished.metadata_json,messageId]);
   const attempts=await Promise.allSettled([call('chat-input.claim-continuation',input),call('chat-input.claim-continuation',{...input,owner:randomUUID()})]);
   expect(attempts.filter(result=>result.status==='fulfilled')).toHaveLength(1);
   expect((await pool.query('SELECT message_id FROM chat_input_queue WHERE thread_id=$1',[threadId])).rows).toEqual([{message_id:messageId}]);
  } finally {vi.unstubAllEnvs();}
 });
 it('provisions active cards only and keeps old Chat bindings and edited copies readable',async()=>{
  vi.stubEnv('DREAM_DECK_POLICY_JSON',JSON.stringify({
   default_system_deck_id:'screenplay_creation_deck',retired_system_deck_ids:[],
   default_plugin_package_name:'drama-forge',default_plugin_version:'1.0.1',default_memory_workspace_config_json:'{}',
   template:{name:'剧本创作团队',name_zh:null,name_en:null,description:null,description_zh:null,description_en:null,icon:null,color:null,
    voices:[{name:'编剧',name_zh:null,name_en:null,system_prompt:'default',icon:null,color:null}]},
  }));
  try {
   const policy=configuredDeckVoicePolicy();
   const evidence={plugin_installation_id:'drama',package_name:'drama-forge',resolved_version:'1.0.1',artifact_digest:'sha256:'+'f'.repeat(64)};
   const plugins=[{...evidence,marketplace:'fixture'},...policy.additional_system_decks.flatMap(deck=>deck.plugins)];
   for(const [index,plugin] of plugins.entries()) {
    await pool.query(`INSERT INTO claude_plugin_installations(id,requested_package_spec,package_name,marketplace,resolved_version,source_type,
     artifact_digest,artifact_path,claude_cli_version,status,operation_id) VALUES ($1,$2,$2,$3,$4,'marketplace',$5,'fixture','1','ready',$1)`,
     [index===0?evidence.plugin_installation_id:randomUUID(),plugin.package_name,plugin.marketplace,plugin.resolved_version,evidence.artifact_digest]);
   }
   const apply=()=>db.transaction(tx=>new DeckVoiceRepository(tx,'2',policy).reconcileDefault(evidence));
   const first=await apply();
   expect((await pool.query('SELECT parent_id FROM decks WHERE id=$1',[first.deck_id])).rows[0].parent_id).toBe('music_creation_deck');
   expect((await pool.query("SELECT id FROM decks WHERE id='screenplay_creation_deck'")).rows).toEqual([]);
   await pool.query(`INSERT INTO decks(id,name,owner_id,is_system,parent_id,has_local_changes) VALUES
     ('screenplay_creation_deck','剧本创作团队',NULL,true,NULL,false),('untouched','剧本创作团队',2,false,'screenplay_creation_deck',false),
     ('edited','我的故事',2,false,'screenplay_creation_deck',true),('edited-voice','剧本创作团队',2,false,'screenplay_creation_deck',false),
     ('legacy','剧本创作团队',2,false,NULL,false),('personal','剧本创作团队',2,false,NULL,false);
     INSERT INTO voices(id,deck_id,name,owner_id,system_prompt) VALUES
     ('original','legacy','编剧',2,'default'),('custom','personal','编剧',2,'my prompt');
     INSERT INTO voices(id,deck_id,name,owner_id,system_prompt,has_local_changes) VALUES ('my-agent','edited-voice','个人编剧',2,'fixture',true);
     INSERT INTO chat_thread(id,user_id,title,deck_id) VALUES ('historical',2,'History','untouched')`);
   expect((await apply()).deck_id).toBe(first.deck_id);
   const catalog=await db.transaction(tx=>new DeckVoiceRepository(tx,'2',policy).catalog());
   expect(catalog.map(row=>row.id).sort()).toEqual([first.deck_id,'edited','edited-voice','personal'].sort());
   expect((await pool.query("SELECT deck_id FROM chat_thread WHERE id='historical'")).rows[0].deck_id).toBe('untouched');
   await expect(db.transaction(tx=>new DeckVoiceRepository(tx,'2',policy).collect('screenplay_creation_deck')))
    .rejects.toMatchObject({code:'COLLECTION_SOURCE_UNAVAILABLE'});
   expect((await pool.query("SELECT count(*)::int AS total FROM decks WHERE id IN ('legacy','untouched')")).rows[0].total).toBe(2);
  } finally {vi.unstubAllEnvs();}
 });
 it('stores immutable creation origin and enforces owner on snapshots',async()=>{
  const f=await fixture();expect((await pool.query('SELECT created_execution_origin FROM chat_thread WHERE id=$1',[f.id])).rows[0].created_execution_origin).toBe('mobile_ios');
  const other={...actor,principal:{...actor.principal,canonical_user_id:'2'}};
  await expect(call('chat-message.resume-snapshot',{thread_id:f.id,message_id:null,dispatch_turn_id:null},other)).rejects.toMatchObject({code:'CHAT_THREAD_NOT_FOUND'});
 });
 it('allows one claimant, excludes the current input and prevents armed replay',async()=>{
  const f=await fixture();
  const concurrent=await Promise.allSettled([call('chat-input.claim-continuation',f.input),call('chat-input.claim-continuation',{...f.input,owner:randomUUID()})]);
  expect(concurrent.filter(v=>v.status==='fulfilled')).toHaveLength(1);
  const accepted=concurrent.find(v=>v.status==='fulfilled') as PromiseFulfilledResult<unknown>;
  let entry=queueEntryResultDto.parse(accepted.value).entry;
  const owner=(await pool.query('SELECT continuation_owner AS owner FROM chat_input_queue WHERE message_id=$1',[f.input.message_id])).rows[0].owner;
  const progress={thread_id:f.id,message_id:entry.message_id,owner,dispatch_turn_id:entry.dispatch_turn_id!,expected_revision:entry.revision,action:'arm_query'};
  entry=queueEntryResultDto.parse(await call('chat-input.continuation-progress',progress)).entry;
  await expect(call('chat-input.continuation-progress',progress)).rejects.toMatchObject({code:'CHAT_CONTINUATION_CLAIM_CONFLICT'});
  await expect(call('chat-input.transition',{thread_id:f.id,message_id:entry.message_id,expected_revision:entry.revision,dispatch_turn_id:entry.dispatch_turn_id,action:'consume'})).rejects.toMatchObject({code:'CHAT_CONTINUATION_REQUIRED'});
  await call('chat-input.continuation-progress',{...progress,expected_revision:entry.revision,action:'mark_unknown'});
  const stopped=continuationSnapshotDto.parse(await call('chat-message.resume-snapshot',{thread_id:f.id,message_id:null,dispatch_turn_id:null}));
  expect(stopped.messages.map(row=>row.id)).toEqual([f.input.message_id]);
  expect((await pool.query('SELECT count(*)::int AS count FROM chat_message WHERE thread_id=$1',[f.id])).rows[0].count).toBe(1);
 });
 it('blocks another device while the grant lives, then accepts only one new turn after loss',async()=>{
  const f=await fixture();
  const subject=randomUUID(),token=randomUUID();
  await pool.query('INSERT INTO identity."user"(id,name,email,"createdAt","updatedAt") VALUES($1,$1,$2,now(),now())',[subject,subject+'@example.invalid']);
  await pool.query(`INSERT INTO identity.runtime_delegations(token_hash,service_client_id,auth_user_id,canonical_user_id,thread_id,scopes,purpose,expires_at)
    VALUES($1,'test',$2,1,$3,ARRAY['dream:read','dream:write'],'server-persistence',now()+interval '5 minutes')`,[token,subject,f.id]);
  const claimed=queueEntryResultDto.parse(await call('chat-input.claim-continuation',f.input)).entry;
  const progress={thread_id:f.id,message_id:f.input.message_id,owner:f.input.owner,dispatch_turn_id:f.input.dispatch_turn_id,expected_revision:claimed.revision};
  const armed=queueEntryResultDto.parse(await call('chat-input.continuation-progress',{...progress,action:'arm_query'})).entry;
  const read={thread_id:f.id,message_id:null,dispatch_turn_id:null};
  await expect(call('chat-message.resume-snapshot',read)).rejects.toMatchObject({code:'CHAT_CONTINUATION_BUSY'});
  await pool.query('UPDATE identity.runtime_delegations SET expires_at=clock_timestamp() WHERE token_hash=$1',[token]);
  const free=continuationSnapshotDto.parse(await call('chat-message.resume-snapshot',read));
  expect(free.messages.map(v=>v.id)).toEqual([f.input.message_id]);
  expect((await pool.query('SELECT status FROM chat_input_queue WHERE message_id=$1',[f.input.message_id])).rows[0].status).toBe('dispatching');
  const next={...f.input,history_digest:free.history_digest};
  const results=await Promise.allSettled([1,2].map(()=>call('chat-input.claim-continuation',{...next,message_id:randomUUID(),owner:randomUUID(),dispatch_turn_id:randomUUID()})));
  expect(results.filter(v=>v.status==='fulfilled')).toHaveLength(1);
  await expect(call('chat-input.continuation-progress',{...progress,expected_revision:armed.revision,action:'complete'})).rejects.toMatchObject({code:'CHAT_CONTINUATION_CLAIM_CONFLICT'});
  expect((await pool.query('SELECT status FROM chat_input_queue WHERE message_id=$1',[f.input.message_id])).rows[0].status).toBe('failed');
 });
 it('rejects stale history before persistence and requires a committed assistant before release',async()=>{
  const f=await fixture();
  await expect(call('chat-input.claim-continuation',{...f.input,message_id:'stale',history_digest:'0'.repeat(64)})).rejects.toMatchObject({code:'CHAT_CONTINUATION_HISTORY_CHANGED'});
  expect((await pool.query('SELECT count(*)::int AS count FROM chat_message WHERE thread_id=$1',[f.id])).rows[0].count).toBe(0);
  const input={...f.input,message_id:randomUUID()};let entry=queueEntryResultDto.parse(await call('chat-input.claim-continuation',input)).entry;
  entry=queueEntryResultDto.parse(await call('chat-input.continuation-progress',{thread_id:f.id,message_id:input.message_id,owner:input.owner,dispatch_turn_id:input.dispatch_turn_id,expected_revision:entry.revision,action:'arm_query'})).entry;
  const p={thread_id:f.id,message_id:input.message_id,owner:input.owner,dispatch_turn_id:input.dispatch_turn_id,expected_revision:entry.revision,action:'complete'};
  await expect(call('chat-input.continuation-progress',p)).rejects.toMatchObject({code:'CHAT_CONTINUATION_RESULT_UNKNOWN'});
  await call('chat-message.persist',{thread_id:f.id,message_id:randomUUID(),role:'assistant',parts:[{type:'text',text:'Saved answer'}],metadata:{turnId:input.dispatch_turn_id,turnStatus:'completed'},history_final_text:null,history_process_available:false,history_projection_version:null});
  entry=queueEntryResultDto.parse(await call('chat-input.continuation-progress',p)).entry;expect(entry.status).toBe('consumed');
  const final=continuationSnapshotDto.parse(await call('chat-message.resume-snapshot',{thread_id:f.id,message_id:null,dispatch_turn_id:null}));expect(final.messages).toHaveLength(2);expect(final.thread.claude_session_id).toBe(f.sid);
 });
 it('retries a proven pre-query failure under the same message without duplicate persistence',async()=>{
  const f=await fixture();let entry=queueEntryResultDto.parse(await call('chat-input.claim-continuation',f.input)).entry;
  entry=queueEntryResultDto.parse(await call('chat-input.continuation-progress',{thread_id:f.id,message_id:f.input.message_id,owner:f.input.owner,dispatch_turn_id:f.input.dispatch_turn_id,expected_revision:entry.revision,action:'fail_before_query'})).entry;
  const retried=queueEntryResultDto.parse(await call('chat-input.claim-continuation',{...f.input,owner:randomUUID(),dispatch_turn_id:randomUUID()})).entry;
  expect(retried.revision).toBeGreaterThan(entry.revision);
  expect((await pool.query('SELECT count(*)::int AS count FROM chat_message WHERE thread_id=$1',[f.id])).rows[0].count).toBe(1);
 });
 it('keeps acknowledged stopped input and permits a later message without replaying that input',async()=>{
  const f=await fixture();let entry=queueEntryResultDto.parse(await call('chat-input.claim-continuation',f.input)).entry;
  const p={thread_id:f.id,message_id:f.input.message_id,owner:f.input.owner,dispatch_turn_id:f.input.dispatch_turn_id,expected_revision:entry.revision,action:'arm_query'};
  entry=queueEntryResultDto.parse(await call('chat-input.continuation-progress',p)).entry;
  entry=queueEntryResultDto.parse(await call('chat-input.continuation-progress',{...p,expected_revision:entry.revision,action:'fail_after_query'})).entry;
  expect(entry.status).toBe('failed');
  const snapshot=continuationSnapshotDto.parse(await call('chat-message.resume-snapshot',{thread_id:f.id,message_id:null,dispatch_turn_id:null}));
  expect(snapshot.messages).toHaveLength(1);
  await expect(call('chat-input.claim-continuation',{...f.input,owner:randomUUID(),dispatch_turn_id:randomUUID()})).rejects.toMatchObject({code:'CHAT_CONTINUATION_ALREADY_CLAIMED'});
  const next=queueEntryResultDto.parse(await call('chat-input.claim-continuation',{...f.input,message_id:randomUUID(),owner:randomUUID(),dispatch_turn_id:randomUUID(),history_digest:snapshot.history_digest})).entry;
  expect(next.status).toBe('dispatching');
 });

});
