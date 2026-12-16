import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
const N=200, MOVES=500;
await db.exec(`
create table int_pos(list_id int, anime_id int, position int, primary key(list_id,anime_id));
create index on int_pos(list_id,position);
create table frac_pos(list_id int, anime_id int, position float8, primary key(list_id,anime_id));
create index on frac_pos(list_id,position);
create table arr(list_id int primary key, anime_ids int[]);
`);
const ids=[...Array(N)].map((_,i)=>i+1);
await db.exec(`insert into int_pos select 1, g, g from generate_series(1,${N}) g;
insert into frac_pos select 1, g, g from generate_series(1,${N}) g;
insert into arr values (1, array(select generate_series(1,${N})));`);
let seed=7; const rnd=n=>{seed=(seed*1103515245+12345)%2**31;return seed%n};
const moves=[...Array(MOVES)].map(()=>[rnd(N),rnd(N)]);
const res={};
async function run(name,fn){let rows=0,renorm=0;const s=performance.now();for(const [f,t] of moves){const r=await fn(f,t);rows+=r.rows;renorm+=r.renorm||0}res[name]={ms:Math.round(performance.now()-s),rowsWritten:rows,avgRowsPerMove:+(rows/MOVES).toFixed(1),renormalizations:renorm}}
await run('integer position (shift)',async(from,to)=>{
  const {rows}=await db.query(`select anime_id,position from int_pos where list_id=1 order by position`);
  const a=rows[from].anime_id, pf=rows[from].position, pt=rows[to].position; if(from===to)return{rows:0};
  await db.exec('begin');
  let r;
  if(pt>pf) r=await db.query(`update int_pos set position=position-1 where list_id=1 and position>$1 and position<=$2`,[pf,pt]);
  else r=await db.query(`update int_pos set position=position+1 where list_id=1 and position>=$1 and position<$2`,[pt,pf]);
  await db.query(`update int_pos set position=$1 where list_id=1 and anime_id=$2`,[pt,a]);
  await db.exec('commit');
  return {rows:r.affectedRows+1};
});
await run('fractional position',async(from,to)=>{
  const {rows}=await db.query(`select anime_id,position from frac_pos where list_id=1 order by position`);
  if(from===to)return{rows:0};
  const a=rows[from].anime_id; const rest=rows.filter((_,i)=>i!==from);
  const before=rest[to-1]?.position ?? rest[0].position-1, after=rest[to]?.position ?? rest.at(-1).position+1;
  let p=(before+after)/2, renorm=0, n=1;
  if(Math.abs(after-before)<1e-9){renorm=1;const r=await db.query(`update frac_pos f set position=s.rn from (select anime_id,row_number() over(order by position) rn from frac_pos where list_id=1) s where f.list_id=1 and f.anime_id=s.anime_id`);n+=r.affectedRows;}
  await db.query(`update frac_pos set position=$1 where list_id=1 and anime_id=$2`,[p,a]);
  return {rows:n,renorm};
});
await run('int[] array on list',async(from,to)=>{
  const {rows}=await db.query(`select anime_ids from arr where list_id=1`);
  const a=[...rows[0].anime_ids]; if(from===to)return{rows:0};
  const [x]=a.splice(from,1); a.splice(to,0,x);
  await db.query(`update arr set anime_ids=$1 where list_id=1`,[a]);
  return {rows:1};
});
// verify all three agree on final order
const o1=(await db.query(`select anime_id from int_pos order by position`)).rows.map(r=>r.anime_id).join();
const o2=(await db.query(`select anime_id from frac_pos order by position`)).rows.map(r=>r.anime_id).join();
const o3=(await db.query(`select anime_ids from arr`)).rows[0].anime_ids.join();
console.table(res); console.log('final orders identical:', o1===o2 && o2===o3);
