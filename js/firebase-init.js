import {APP_CONFIG} from './config.js?v=20261210-32';
const promises=new Map();
export function firebaseReady() { return ['apiKey','authDomain','databaseURL','projectId','appId'].every(k=>APP_CONFIG.firebase[k] && !APP_CONFIG.firebase[k].includes('YOUR_')); }
export async function initFirebase(role='player') {
  if (!firebaseReady()) throw new Error('正式環境尚未連線。請先完成 Firebase 設定；現在可以從首頁開啟操作示範。');
  if (!promises.has(role)) promises.set(role,(async()=>{
    const [appSdk,authSdk,dbSdk]=await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js')
    ]);
    const app=appSdk.initializeApp(APP_CONFIG.firebase,role==='host'?'gideon-event-host':role==='stage'?'gideon-stage-device':'gideon-event-player');
    const auth=authSdk.getAuth(app),db=dbSdk.getDatabase(app);
    await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
    await auth.authStateReady();
    return {auth,db,authSdk,dbSdk};
  })().catch(e=>{promises.delete(role);throw e;}));
  return promises.get(role);
}
