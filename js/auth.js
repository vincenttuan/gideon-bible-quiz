import {initFirebase} from './firebase-init.js?v=20261206-2';
export async function isAdmin() {
  const {auth,db,dbSdk}=await initFirebase();
  if (!auth.currentUser || auth.currentUser.isAnonymous) return false;
  return (await dbSdk.get(dbSdk.ref(db,`admins/${auth.currentUser.uid}`))).val()===true;
}
export async function hostLogin(email,password) {
  const {auth,authSdk}=await initFirebase();
  await authSdk.signInWithEmailAndPassword(auth,email,password);
  if (!await isAdmin()) { await authSdk.signOut(auth);throw new Error('此帳號沒有主持人權限，請由 Firebase 管理者設定 UID。'); }
  return auth.currentUser;
}
export async function anonymousLogin() {
  const {auth,authSdk}=await initFirebase();
  return auth.currentUser || (await authSdk.signInAnonymously(auth)).user;
}
export async function logout() {const {auth,authSdk}=await initFirebase();await authSdk.signOut(auth);}
