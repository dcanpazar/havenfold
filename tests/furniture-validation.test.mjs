import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source=await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)),'..','src','furnitureValidation.ts'),'utf8');
const js=ts.transpile(source,{module:ts.ModuleKind.ESNext});
const {positiveMetres,productUrl}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('furniture measurements convert centimetres to metres',()=>{
  assert.equal(positiveMetres('120','Width'),1.2);
  assert.equal(positiveMetres('0.5','Depth'),.005);
  for(const value of ['','0','-1','Infinity','NaN','10001'])assert.throws(()=>positiveMetres(value,'Width'));
});

test('product links reject unsafe schemes and credentials',()=>{
  assert.equal(productUrl(''),null);
  assert.equal(productUrl('https://example.com/product'),'https://example.com/product');
  for(const value of ['javascript:alert(1)','file:///secret','https://user:pass@example.com/','example.com'])assert.throws(()=>productUrl(value));
});
