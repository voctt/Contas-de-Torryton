import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  getDocsFromServer,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBSvCK42aB-HxGx0LXBLottMnlMJ3k7FqA",
  authDomain: "contas-de-torryton.firebaseapp.com",
  projectId: "contas-de-torryton",
  storageBucket: "contas-de-torryton.firebasestorage.app",
  messagingSenderId: "781967296752",
  appId: "1:781967296752:web:bd654979f93983be0eda35"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Autenticação
export function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function logoutUser() {
  return signOut(auth);
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// Listeners em Tempo Real
export function listenCollection(colName, callback) {
  return onSnapshot(query(collection(db, colName)), (snap) => {
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(items);
  });
}

// Leitura Forçada Direto do Servidor
export async function fetchAllFromServer() {
  const [expSnap, incSnap, projSnap] = await Promise.all([
    getDocsFromServer(collection(db, "lancamentos")),
    getDocsFromServer(collection(db, "receitas")),
    getDocsFromServer(collection(db, "projetos"))
  ]);

  const expenses = expSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const incomes = {};
  incSnap.docs.forEach((d) => {
    incomes[d.id] = d.data();
  });
  const projects = projSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return { expenses, incomes, projects };
}

// CRUD Lançamentos
export function createExpense(payload) {
  return addDoc(collection(db, "lancamentos"), {
    ...payload,
    paidMonths: {},
    deductions: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export function updateExpense(id, payload) {
  return updateDoc(doc(db, "lancamentos", id), {
    ...payload,
    updatedAt: serverTimestamp()
  });
}

export function removeExpense(id) {
  return deleteDoc(doc(db, "lancamentos", id));
}

// CRUD Entradas & Reservas Mensais
export function saveMonthIncome(ym, payload) {
  return setDoc(doc(db, "receitas", ym), {
    ...payload,
    updatedAt: serverTimestamp()
  });
}

// CRUD Projetos
export function createProject(payload) {
  return addDoc(collection(db, "projetos"), {
    ...payload,
    createdAt: serverTimestamp()
  });
}

export function removeProject(id) {
  return deleteDoc(doc(db, "projetos", id));
}
