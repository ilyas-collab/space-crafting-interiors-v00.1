import { initializeApp } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";


const firebaseConfig = {
  apiKey: "AIzaSyAbjpkt-Yqj1KBVX_T46Sdv_sGfgEcxzeo",
  authDomain: "comfort-furniture-4a5cc.firebaseapp.com",
  projectId: "comfort-furniture-4a5cc",
  storageBucket: "comfort-furniture-4a5cc.firebasestorage.app",
  messagingSenderId: "98208071538",
  appId: "1:98208071538:web:d055d697952f24003d67eb"
};


export { firebaseConfig };

const app = initializeApp(firebaseConfig);
export { app };

const db = getFirestore(app);
export const auth = getAuth(app);


export {
    db,
    collection,
    addDoc,
    getDocs,
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
};
