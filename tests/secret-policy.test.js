import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {scanSecrets} from '../scripts/secret-policy.mjs';
const scan=(text,path='js/example.js',keys=[])=>scanSecrets(path,Buffer.from(text),keys);

test('reject credential files including binary containers',()=>{
  for(const path of ['.env','.env.production','credentials.json','private/server.key','my-service-account.json','app-firebase-adminsdk-test.json','backup.private.json'])assert.ok(scan('',path).length,path);
  assert.ok(scanSecrets('cert.p12',Buffer.from([0,1,2])).length);
  assert.equal(scan('EXAMPLE_ONLY','.env.example').length,0);
});
test('reject LINE secrets, Firebase tokens, passwords and quoted JSON fields without reporting values',()=>{
  for(const name of ['LINE_CHANNEL_SECRET','channelAccessToken','FIREBASE_TOKEN','refresh_token','client_secret','hostPassword','password']){
    const value='test'+'-credential-value';
    const findings=scan(`${name} = '${value}';`);
    assert.ok(findings.length,name);assert.ok(!JSON.stringify(findings).includes(value));
    assert.ok(scan(JSON.stringify({[name]:value})).length);
  }
});
test('reject private keys, service accounts and provider tokens',()=>{
  assert.ok(scan('-----BEGIN '+'PRIVATE KEY-----').length);
  assert.ok(scan(JSON.stringify({type:['service','account'].join('_')})).length);
  assert.ok(scan('gh'+'p_'+'a'.repeat(36)).length);
  assert.ok(scan('Bearer '+'a'.repeat(32)).length);
});
test('only the exact reviewed public key in the reviewed file is allowed',()=>{
  const key='AI'+'za'+'A'.repeat(35),path='js/config.js';
  const allowed=[{path,sha256:createHash('sha256').update(key).digest('hex')}];
  assert.equal(scan(key,path,allowed).length,0);
  assert.ok(scan(key,'docs/copy.txt',allowed).length);
  assert.ok(scan(key.replace(/A$/,'B'),path,allowed).length);
});
test('empty placeholders, runtime SDK usage and public IDs remain allowed',()=>{
  assert.equal(scan('channelSecret = "YOUR_CHANNEL_SECRET";').length,0);
  assert.equal(scan('channelSecret = "";').length,0);
  assert.equal(scan('const token = liff.getAccessToken(); const liffId="1234567890-abcDEF";').length,0);
});
