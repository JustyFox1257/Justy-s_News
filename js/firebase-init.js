import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

const firebaseConfig = {
  apiKey: "AIzaSyDs_vT3HCWu25j9jVt1ZTdUxpHIpjw23Bo",
  authDomain: "justysnews-38885.firebaseapp.com",
  projectId: "justysnews-38885",
  storageBucket: "justysnews-38885.firebasestorage.app",
  messagingSenderId: "608486411918",
  appId: "1:608486411918:web:47cc479e6feac9868ec3df"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

window.firebaseConfig = firebaseConfig;
window.app = app;
window.db = db;
window.auth = auth;
window.firebaseReady = true;

document.dispatchEvent(new CustomEvent('firebase-ready', { detail: { app, db, auth } }));