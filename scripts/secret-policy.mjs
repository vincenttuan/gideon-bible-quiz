import {createHash} from 'node:crypto';

// Exact file + SHA-256 allowlist for reviewed PUBLIC browser keys only.
// Never allowlist server secrets, passwords, private keys or access tokens.
export function scanSecrets(path,bytes,publicKeys=[]){
  const findings=[];
  const add=(kind,line=1)=>findings.push({path,line,kind});
  if(/(?:^|\/)(?:\.env(?:\..*)?|.*(?:service[-_]?account|firebase[-_]?adminsdk).*\.json|credentials\.json|client_secret.*\.json|.*\.(?:pem|key|p12|pfx)|.*\.private\.json)$/i.test(path)
    && !/\.env\.(?:example|sample|template)$/.test(path))add('credential-file');
  if(bytes.includes(0))return findings;
  const text=bytes.toString('utf8');
  const patterns=[
    ['private-key',/-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/g],
    ['service-account',/"type"\s*:\s*"service_account"/g],
    ['provider-token',/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|ya29\.[A-Za-z0-9_-]{20,}|1\/\/[A-Za-z0-9_-]{30,})/g],
    ['bearer-token',/Bearer\s+[A-Za-z0-9_.+/=-]{25,}/gi],
    ['credential-literal',/(?:channel[_-]?secret|channel[_-]?access[_-]?token|client[_-]?secret|refresh[_-]?token|access[_-]?token|private[_-]?key|database[_-]?secret|firebase[_-]?token|(?:host|admin)?password)\s*["']?\s*[:=]\s*(["'`])([^"'`\r\n]+)\1/gi],
    ['unreviewed-google-key',/AIza[0-9A-Za-z_-]{35}/g],
  ];
  for(const [kind,pattern] of patterns){
    for(const match of text.matchAll(pattern)){
      if(kind==='credential-literal' && /^(?:YOUR_[A-Z0-9_]+|<[^>]+>|REPLACE_ME|EXAMPLE_ONLY)$/.test(match[2]))continue;
      if(kind==='unreviewed-google-key'){
        const sha256=createHash('sha256').update(match[0]).digest('hex');
        if(publicKeys.some(k=>k.path===path && k.sha256===sha256))continue;
      }
      add(kind,text.slice(0,match.index).split('\n').length);
    }
  }
  return findings;
}
