// Isolated PostgreSQL WASM regression test; never connects to Supabase.
// See README.md for the pinned test dependency and invocation.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const db = new PGlite();
await db.exec(`
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
CREATE TABLE public.profiles(id uuid primary key,user_id uuid,display_name text,created_at timestamptz default now(),referred_by_profile_id uuid,acquisition_source text);
CREATE TABLE public.chart_profiles(label text,owner_profile_id uuid);
CREATE TABLE public.partner_links(partner_name text,owner_profile_id uuid,partner_profile_id uuid,status text);
CREATE TABLE public.bond_saved_partners(name text,profile_id uuid);
CREATE TABLE public.share_cards(
 id uuid primary key, profile_id uuid not null, card_type text, source_type text, source_id text, share_title text, share_body text, share_context text, share_text text, image_url text, deep_link text, brand_variant text, language_code text, raw_payload jsonb, created_at timestamptz default now(), revoked_at timestamptz);
ALTER TABLE public.share_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY share_select_own ON public.share_cards FOR SELECT TO authenticated using (profile_id='10000000-0000-0000-0000-000000000001');
CREATE POLICY share_insert_own ON public.share_cards FOR INSERT TO authenticated WITH CHECK (profile_id='10000000-0000-0000-0000-000000000001');
CREATE POLICY share_update_own ON public.share_cards FOR UPDATE TO authenticated USING (profile_id='10000000-0000-0000-0000-000000000001') WITH CHECK (profile_id='10000000-0000-0000-0000-000000000001');
INSERT INTO public.profiles(id,user_id,display_name) VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003','Sample Owner');
`);
const migration = fs.readFileSync(new URL('../migrations/20261227172925_share_publication_guardrails.sql', import.meta.url), 'utf8');
await db.exec(migration);
const owner='10000000-0000-0000-0000-000000000001';
const id = i => '20000000-0000-0000-0000-'+String(i).padStart(12,'0');
async function add(i,type,source,d,{legacyTitle='A past chapter',legacyBody='A fresh start',legacyContext='Private question',hash=null,expired=false,revoked=false}={}) {
 await db.query('INSERT INTO share_cards(id,profile_id,card_type,source_type,share_title,share_body,share_context,language_code,raw_payload,snapshot_hash,created_at,revoked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [id(i),owner,type,source,legacyTitle,legacyBody,legacyContext,'en',JSON.stringify(d),hash,expired?'2020-01-01T00:00:00Z':new Date(),revoked?new Date():null]);
}
const payload = (source,data)=>({v:1,type:'decode',source,locale:'en',data});
await add(1,'decode','card_you',payload('you',{title:'A meaningful reading',body:'Learn by doing',name:'Sample',raw_birth_input:{date:'1992-01-01'},private_key:'not public'}),{hash:'a'.repeat(64)});
await add(2,null,'quick_proof',{dob:'1992-01-01',secret:'keep private'});
await add(3,null,'ask_answer',{}, {legacyBody:'Call 98765 43210'});
await add(12,null,'quick_proof',{}, {legacyBody:'Sample Owner has a private concern'});
await db.query('INSERT INTO public.chart_profiles(label,owner_profile_id) VALUES($1,$2)', ['PartnerExample',owner]);
await add(13,null,'quick_proof',{}, {legacyBody:'PartnerExample has a private concern'});
await add(4,'decode','card_you',payload('you',{title:'Expired result'}),{expired:true});
await add(5,'decode','card_you',payload('you',{title:'Revoked result'}),{revoked:true});
const planets=['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'].map((name,sign)=>({name,sign,degree:89}));
await add(6,'decode','card_chart',payload('chart',{title:'Chart',chart:{lagna:2,planets,private:'hidden date'}}),{hash:'b'.repeat(64)});
await add(7,'decode','card_you',payload('you',{title:'Legacy first name',name:'Sample'}));
await add(8,'chapter','card_forecast',{v:1,type:'chapter',source:'forecast',data:{title:'Current',transition:{title:'New phase',body:'Important changes',period:'October 2027',secret:'not projected'}}});
await add(9,'calendar','card_calendar',{v:1,type:'calendar',source:'calendar',data:{title:'Housewarming',event:{date:'2027-01-12',start:'10:20',end:'11:40',city:'Hyderabad',timezone:'Asia/Kolkata',intent:'work'}}});
function assert(x,msg){ if(!x) throw Error(msg); console.log('PASS: '+msg); }
async function lookup(i){const result=await db.query('SELECT public.get_share_card($1) card',[id(i)]);return result.rows[0].card;}
await db.exec('SET ROLE anon;');
const card=await lookup(1);
assert(card.payload.data.name==='Sample','explicit first name supported');
assert(!JSON.stringify(card).includes('not public')&&!JSON.stringify(card).includes('raw_birth_input')&&!JSON.stringify(card).includes(owner),'public response omits raw and private IDs');
const legacy=await lookup(2);
assert(legacy.payload.source==='past'&&legacy.payload.data.title==='A past chapter'&&!JSON.stringify(legacy).includes('keep private'),'legacy native maps to safe projected card');
assert(await lookup(3)===null,'legacy private text blocked');
assert(await lookup(12)===null,'legacy known owner name blocked');
assert(await lookup(13)===null,'legacy saved chart name blocked');
assert(await lookup(4)===null,'expired card unavailable');
assert(await lookup(5)===null,'revoked card unavailable');
const chart=await lookup(6);
assert(chart.payload.data.chart.planets.length===9&&!JSON.stringify(chart).includes('degree')&&!JSON.stringify(chart).includes('hidden date'),'chart projection only sign indices and nine planets');
assert(!(await lookup(7)).payload.data.name,'legacy web first name removed');
assert((await lookup(8)).payload.data.transition.period==='October 2027'&&!JSON.stringify(await lookup(8)).includes('not projected'),'future transition sanitized');
assert((await lookup(9)).payload.data.event.timezone==='Asia/Kolkata','calendar timezone retained');
let directDenied=false; try{await db.query('SELECT * FROM public.share_cards');}catch{directDenied=true;} assert(directDenied,'anon raw table denied');
await db.exec('RESET ROLE; SET ROLE authenticated;');
await db.query("UPDATE public.share_cards SET revoked_at=now() WHERE id=$1",[id(1)]);
assert(await lookup(1)===null,'revoke removes visibility');
await db.query("UPDATE public.share_cards SET revoked_at=null WHERE id=$1",[id(1)]);
assert(await lookup(1)===null,'direct reactivation refused');
let mutateDenied=false; try{await db.query("UPDATE public.share_cards SET share_title='new' WHERE id=$1",[id(1)]);}catch{mutateDenied=true;} assert(mutateDenied,'direct payload mutation refused');
await db.exec('RESET ROLE;');
await add(10,'decode','card_you',payload('you',{title:'New payload after revoke'}),{hash:'a'.repeat(64)});
let dedupDenied=false; try{await add(11,'decode','card_you',payload('you',{title:'Duplicate active hash'}),{hash:'a'.repeat(64)});}catch(e){dedupDenied=e.code==='23505';}
assert(dedupDenied,'active snapshot hash unique per owner');
let namedPublicationDenied=false; try{await add(14,'decode','card_you',payload('you',{title:'PartnerExample likes learning'}),{hash:'c'.repeat(64)});} catch(e){namedPublicationDenied=e.code==='23514';} assert(namedPublicationDenied,'typed publication with known name rejected before creating link');
await db.close();
