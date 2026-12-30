const test=require('node:test');
const assert=require('node:assert/strict');
const {createFetch}=require('../network');
test('returns desktop response without fallback',async()=>{
 const response=new Response('ok');let calls=0;
 const request=createFetch({platform:'win32',fetchImpl:async()=>response,curlImpl:async()=>{calls++}});
 assert.equal(await request('https://example.com'),response);assert.equal(calls,0);
});
test('uses public HTTPS fallback when desktop networking fails',async()=>{
 const request=createFetch({platform:'win32',fetchImpl:async()=>{throw TypeError('fetch failed')},curlImpl:async()=>new Response('fallback')});
 assert.equal(await (await request('https://example.com')).text(),'fallback');
});
test('never sends credentials or POST requests to curl',async()=>{
 let calls=0;
 const request=createFetch({platform:'win32',fetchImpl:async()=>{throw TypeError('fetch failed')},curlImpl:async()=>{calls++}});
 await assert.rejects(request('https://example.com/?secret=hidden',{headers:{Authorization:'Bearer secret'}}),e=>e.message.includes('example.com')&&!e.message.includes('hidden'));
 await assert.rejects(request('https://example.com',{method:'POST',body:'secret'}),/Не удалось подключиться/);
 assert.equal(calls,0);
});
test('reports cancellation without fallback',async()=>{
 let calls=0;const controller=new AbortController();controller.abort();
 const request=createFetch({platform:'win32',fetchImpl:async()=>{throw Error()},curlImpl:async()=>{calls++}});
 await assert.rejects(request('https://example.com',{signal:controller.signal}),/отменён/);assert.equal(calls,0);
});
