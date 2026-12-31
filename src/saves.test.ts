import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaves, type Problem, type Profile} from './saves';

const empty: Profile = {revision:0,totalCoins:0,wins:0,bestTime:null,selectedBuggy:'sandripper'};
const finish = {...empty,totalCoins:12,wins:1,bestTime:56};
test('lost reply after commit reconciles once without another PUT', async () => {
  const methods:string[]=[];
  const notices:Problem[]=[];
  const queue = createSaves(empty, n=>notices.push(n), async opts=>{
    methods.push(opts.method!);
    if(opts.method==='PUT') throw new Error('lost reply');
    return Response.json({...finish,revision:1});
  });
  await queue.save(finish);
  assert.ok(notices.at(-1)?.retry);
  await queue.retry();
  assert.deepEqual(methods,['PUT','GET']);
  assert.equal(notices.at(-1),null);
});
test('conflict freezes queued and future writes and reports the server value',async()=>{
  const methods:string[]=[];
  const notices:Problem[]=[];
  const queue=createSaves(empty,n=>notices.push(n),async opts=>{
    methods.push(opts.method!);
    return opts.method==='PUT'?new Response(null,{status:409}):Response.json({...empty,revision:2,totalCoins:35});
  });
  const start=queue.save(finish);
  await queue.save({...finish,wins:2});
  await start;
  await queue.retry();
  assert.deepEqual(methods,['PUT','GET']);
  assert.match(notices.at(-1)?.message || '',/Coins: 12 → 35/);
});
test('failed write and unavailable GET stay paused until a successful read',async()=>{
  const methods:string[]=[];
  const queue=createSaves(empty,()=>{},async opts=>{
    methods.push(opts.method!);
    if(methods.length<=2) throw new Error('offline');
    return Response.json(opts.method==='GET'?empty:{revision:1});
  });
  await queue.save(finish);
  await queue.retry();
  await queue.retry();
  assert.deepEqual(methods,['PUT','GET','GET','PUT']);
});
