import {initFirebase} from './firebase-init.js?v=20261207-16b';
// 活動專用共用帳號；固定密碼依主持人要求設定。
export const EVENT_HOST_EMAIL='christmas-host@gideon-bible-quiz-2026-vt.firebaseapp.com';
export const EVENT_HOST_PASSWORD='gideon';
export async function isAdmin() {
  const {auth,db,dbSdk}=await initFirebase('host');
  if (!auth.currentUser || auth.currentUser.isAnonymous) return false;
  return (await dbSdk.get(dbSdk.ref(db,`admins/${auth.currentUser.uid}`))).val()===true;
}
export async function hostLogin(password) {
  if(password!==EVENT_HOST_PASSWORD)throw new Error('主持人密碼不正確，請重新輸入。');
  const {auth,authSdk}=await initFirebase('host');
  await authSdk.signInWithEmailAndPassword(auth,EVENT_HOST_EMAIL,password);
  if (!await isAdmin()) { await authSdk.signOut(auth);throw new Error('此帳號沒有主持人權限，請由 Firebase 管理者設定 UID。'); }
  return auth.currentUser;
}
export async function anonymousLogin() {
  const {auth,authSdk}=await initFirebase();
  return auth.currentUser || (await authSdk.signInAnonymously(auth)).user;
}
export async function logout() {const {auth,authSdk}=await initFirebase('host');await authSdk.signOut(auth);}
