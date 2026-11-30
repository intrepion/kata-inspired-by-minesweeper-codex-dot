import test from "node:test";
import assert from "node:assert/strict";
import {createGame,reveal,flag,neighbors,elapsed,encode,decode,recordBest,seeded} from "../../src/game.ts";
test("protected opening and an illegal second revealed mine never become a valid save",()=>{
 const g=createGame("beginner"); flag(g,40);reveal(g,40,1000,seeded(42));assert.equal(g.status,"ready");
 flag(g,40);reveal(g,40,1000,seeded(42));
 assert.equal(g.status,"active");
 assert.equal(g.cells.filter(c=>c.mine).length,10);
 assert.ok([40,...neighbors(g,40)].every(i=>!g.cells[i].mine));
 const mines=g.cells.flatMap((c,i)=>c.mine?[i]:[]);
 reveal(g,mines[0],2000);assert.equal(g.status,"lost");assert.equal(elapsed(g,8000),1000);
 assert.equal(decode(encode(g,2000),50000)?.status,"lost");
 g.cells[mines[1]].revealed=true;assert.equal(decode(encode(g,2000),50000),null);
});
test("win survives restore and only improves a best-time record",()=>{
 const g=createGame("beginner");reveal(g,40,1000,seeded(42));
 g.cells.forEach((c,i)=>{if(!c.mine)reveal(g,i,3000)});
 assert.equal(g.status,"won");
 const restored=decode(encode(g,3000),60000);assert.ok(restored);
 assert.equal(elapsed(restored,80000),2000);
 assert.deepEqual(recordBest({},restored),{beginner:2000});
 assert.deepEqual(recordBest({beginner:1500},restored),{beginner:1500});
});
