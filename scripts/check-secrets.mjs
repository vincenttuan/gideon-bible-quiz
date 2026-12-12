import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {scanSecrets} from './secret-policy.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const staged=process.argv.includes('--staged');
const git=args=>execFileSync('git',args,{cwd:root,maxBuffer:32*1024*1024});
// Scan the index for commits; use the committed/index inventory for working tree checks.
const allowlist=JSON.parse(staged?git(['show',':scripts/public-browser-keys.json']).toString('utf8'):readFileSync(new URL('public-browser-keys.json',import.meta.url),'utf8'));
const files=git(['ls-files','-z']).toString('utf8').split('\0').filter(Boolean);
const findings=[];
let scanned=0;
for(const path of files){
  let bytes;
  try {bytes=staged?git(['show',`:${path}`]):readFileSync(new URL('../'+path,import.meta.url));}
  catch {console.error(`Unable to scan tracked file: ${path}`);process.exit(1);}
  findings.push(...scanSecrets(path,bytes,allowlist));scanned++;
}
if(findings.length){
  console.error('Secret check FAILED. Values are redacted; do not commit these files.');
  for(const f of findings)console.error(`${f.path}:${f.line} [${f.kind}]`);
  process.exitCode=1;
}else console.log(`Secret check passed: ${scanned} tracked files (${staged?'staged content':'working tree'}).`);
