import {bankMaxScore} from './scoring.js?v=20261217-51';
import {DRIVE_CONFIG} from './drive-config.js?v=20261210-32';
import {createDriveLibrary} from './drive-library.js?v=20261210-32';

export function initDrivePicker({onImport,onBusy,initialId}){
  const byId=id=>document.getElementById(id),select=byId('drive-files'),search=byId('drive-search'),refresh=byId('drive-refresh'),load=byId('drive-load'),status=byId('drive-status');
  let files=[],busy=false,library;
  function message(text,error=false){status.textContent=text;status.classList.toggle('error',error);}
  function controls(){refresh.disabled=busy;search.disabled=busy||!files.length;select.disabled=busy||!select.options.length;load.disabled=busy||!select.value;}
  function filter(){
    const selected=select.value,term=search.value.trim().toLocaleLowerCase();
    const visible=files.filter(file=>file.name.toLocaleLowerCase().includes(term));
    select.replaceChildren();
    for(const file of visible){const option=document.createElement('option');option.value=file.id;option.textContent=file.name;select.append(option);}
    if(visible.some(file=>file.id===selected))select.value=selected;
    byId('drive-count').textContent=files.length?`顯示 ${visible.length} / ${files.length} 份 JSON 題庫`:'';
    controls();
  }
  async function run(fn){if(busy)return;busy=true;onBusy(true);controls();try{await fn();}catch(error){message(error.message,true);}finally{busy=false;onBusy(false);controls();}}
  async function reload(preset){await run(async()=>{message('正在讀取 Google Drive 題庫清單…');library??=createDriveLibrary(DRIVE_CONFIG);const result=await library.list();files=result;filter();
    if(preset){
      select.value=preset;
      const file=files.find(f=>f.id===preset);
      if(!file)throw new Error('指定題庫不在清單內，請重新整理或手動選擇。');
      await importFile(file);
      byId('bank-status').scrollIntoView({block:'start',behavior:'instant'});
      return;
    }
    message(files.length?'請選擇題庫，再按「載入選取題庫」。':'資料夾內目前沒有可讀取的 JSON 題庫。上傳檔案後按「重新整理清單」。');});}
  refresh.onclick=()=>reload();search.oninput=filter;select.onchange=controls;
  async function importFile(file){if(!file)throw new Error('請先選擇一份題庫。');message(`正在載入「${file.name}」…`);const result=await library.load(file);onImport(result.questions,result.name);message(`已載入「${result.name}」：${result.questions.length} 題，基本滿分 ${bankMaxScore(result.questions)} 分。`);}
  load.onclick=()=>run(()=>importFile(files.find(f=>f.id===select.value)));
  reload(initialId);
  return {setBusy(value){busy=value;controls();}};
}
