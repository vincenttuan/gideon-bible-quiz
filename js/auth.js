import {initFirebase} from './firebase-init.js?v=20261210-32';
export async function anonymousLogin() {
  const {auth,authSdk}=await initFirebase();
  return auth.currentUser || (await authSdk.signInAnonymously(auth)).user;
}
