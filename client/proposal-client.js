import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";

const app = initializeApp({
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: "lanofgajanan-her.firebaseapp.com",
  projectId: "lanofgajanan-her",
  storageBucket: "lanofgajanan-her.firebasestorage.app",
  messagingSenderId: "458740696831",
  appId: "1:458740696831:web:2276a18bf280d99666eeca",
});

const auth = getAuth(app);
const api = "/her/api/proposals";
let signingIn;

async function requireUser() {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  signingIn ??= signInWithPopup(auth, new GoogleAuthProvider())
    .then(({ user }) => user)
    .catch(({ code }) => {
      if (code === "auth/popup-blocked") throw Error("Allow pop-ups here and try again.");
      if (code === "auth/popup-closed-by-user") throw Error("Google sign-in was canceled.");
      throw Error("Couldn’t sign in with Google. Try again.");
    })
    .finally(() => { signingIn = null; });
  return signingIn;
}

async function request(path, options = {}, authenticated = false) {
  const headers = new Headers(options.headers);
  if (authenticated) {
    const user = auth.currentUser;
    if (!user) throw Error("Sign in with Google to continue.");
    headers.set("Authorization", "Bearer " + await user.getIdToken());
  }
  let response;
  try {
    response = await fetch(api + path, { ...options, headers });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw Error("Couldn’t reach the proposal server. Try again.");
  }
  const result = await response.json().catch(() => null);
  if (!result && response.status === 429) throw Error("Too many requests. Try again shortly.");
  if (!result && response.status === 413) throw Error("Keep the photos and audio under 100 MB combined.");
  if (!response.ok || result === null)
    throw Error(result?.error || "The proposal server is unavailable. Try again later.");
  return result;
}

window.herProposals = {
  requireUser,
  signOut: () => signOut(auth),
  async publish({ film, password, photos, audio, signal }) {
    const form = new FormData();
    form.set("film", JSON.stringify(film));
    form.set("password", password);
    for (const photo of photos) form.append("photo", photo, "portrait.jpg");
    if (audio) form.set("audio", audio, "soundtrack");
    if (photos.reduce((size, photo) => size + photo.size, audio?.size || 0) > 100_000_000)
      throw Error("Keep the photos and audio under 100 MB combined.");
    return request("", { method: "POST", body: form, signal }, true);
  },
  list: () => request("", {}, true),
  remove: (id) => request("/" + encodeURIComponent(id), { method: "DELETE" }, true),
  unlock: (id, password) => request("/" + encodeURIComponent(id) + "/unlock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  }),
};
