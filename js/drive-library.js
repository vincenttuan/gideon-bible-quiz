import {validateBank} from './scoring.js?v=20261207-16b';

export const MAX_BANK_BYTES=500000;
export function parseQuestionBank(text){
  let data;
  try{data=JSON.parse(text.replace(/^\uFEFF/,''));}
  catch{throw new Error('這份檔案不是有效的 JSON，請檢查格式後重試。');}
  return validateBank(data);
}
const isJson=file=>/\.json$/i.test(file.name||'') || file.mimeType==='application/json';
const validId=id=>typeof id==='string' && /^[a-zA-Z0-9_-]{10,200}$/.test(id);

// API keys can read public files only. No Google login tokens or private-file credentials are used.
export function createDriveLibrary(config,fetcher=globalThis.fetch){
  if(!validId(config.folderId)||!config.apiKey)throw new Error('Google Drive 題庫來源尚未設定。');
  async function request(path,params={},resourceKey='',limit=2000000){
    const url=new URL(`https://www.googleapis.com/drive/v3/${path}`);
    for(const [k,v] of Object.entries({...params,key:config.apiKey}))url.searchParams.set(k,v);
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    const headers={Accept:'application/json'};
    if(resourceKey)headers['X-Goog-Drive-Resource-Keys']=resourceKey;
    try{
      const response=await fetcher(url.href,{headers,credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!response.ok){
        if(response.status===403||response.status===404)throw new Error('無法讀取 Google Drive 題庫。請確認資料夾及檔案仍允許「知道連結者可檢視」，並從正式網站操作。');
        if(response.status===429)throw new Error('Google Drive 暫時限制讀取次數，請稍後重新整理清單。');
        throw new Error('Google Drive 暫時無法讀取，請稍後再試。');
      }
      if(Number(response.headers.get('content-length'))>limit)throw new Error('題庫檔案過大，請使用 500 KB 以內的 JSON。');
      const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,text='';
      try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit){await reader.cancel();throw new Error('題庫檔案過大，請使用 500 KB 以內的 JSON。');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
      finally{reader.releaseLock();}
      return text;
    }catch(error){
      if(error.name==='AbortError')throw new Error('Google Drive 讀取逾時，請確認網路後重試。');
      if(error instanceof TypeError)throw new Error('無法連線到 Google Drive，請確認網路後重試。');
      throw error;
    }finally{clearTimeout(timer);}
  }
  return {
    async list(){
      const files=new Map(),seen=new Set();let pageToken='';
      do{
        const data=JSON.parse(await request('files',{q:`'${config.folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`,fields:'nextPageToken,files(id,name,mimeType,size,modifiedTime,resourceKey)',pageSize:100,orderBy:'name_natural',supportsAllDrives:true,includeItemsFromAllDrives:true,...(pageToken?{pageToken}:{})}));
        for(const file of data.files||[])if(validId(file.id)&&isJson(file))files.set(file.id,file);
        pageToken=data.nextPageToken||'';
        if(pageToken&&seen.has(pageToken))throw new Error('題庫清單分頁異常，請重新整理。');
        seen.add(pageToken);
      }while(pageToken);
      return [...files.values()].sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant',{numeric:true})||a.id.localeCompare(b.id));
    },
    async load(file){
      if(!validId(file?.id))throw new Error('請先從清單選擇題庫。');
      const resourceKey=file.resourceKey?`${file.id}/${file.resourceKey}`:'';
      const metadata=JSON.parse(await request(`files/${encodeURIComponent(file.id)}`,{fields:'id,name,mimeType,size,parents,trashed,resourceKey',supportsAllDrives:true},resourceKey));
      // Public API-key requests can omit parents even when the parent folder is shared.
      const inFolder=metadata.parents?metadata.parents.includes(config.folderId):(await this.list()).some(item=>item.id===file.id);
      if(metadata.trashed||!inFolder||!isJson(metadata))throw new Error('這份 JSON 已移出指定資料夾或已刪除，請重新整理清單。');
      if(Number(metadata.size)>MAX_BANK_BYTES)throw new Error('題庫檔案過大，請使用 500 KB 以內的 JSON。');
      const key=metadata.resourceKey?`${file.id}/${metadata.resourceKey}`:resourceKey;
      const text=await request(`files/${encodeURIComponent(file.id)}`,{alt:'media',supportsAllDrives:true},key,MAX_BANK_BYTES);
      return {name:metadata.name,questions:parseQuestionBank(text)};
    }
  };
}
