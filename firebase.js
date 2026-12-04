import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDocsFromServer,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD4_PLACEHOLDER_YOUR_KEY",
  authDomain: "contas-de-torryton.firebaseapp.com",
  projectId: "contas-de-torryton",
  storageBucket: "contas-de-torryton.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:000000000000"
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

export function getCurrentActorName() {
  const email = (auth.currentUser?.email || "").toLowerCase();
  if (!email) return "Sistema";
  if (email.includes("klapowsko") || email.includes("willian") || email.includes("voctt")) {
    return "Willian";
  }
  return "Ingred";
}

// Listener em tempo real por coleção
export function listenCollection(colName, callback) {
  return onSnapshot(collection(db, colName), (snapshot) => {
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(items);
  });
}

// Leitura direta do servidor (Sincronizar agora)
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
    overrides: {},
    createdAt: serverTimestamp()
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

// Receitas & Reservas por Mês
export function saveMonthIncome(ym, payload) {
  return setDoc(
    doc(db, "receitas", ym),
    {
      ...payload,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export function deleteMonthIncome(ym) {
  return deleteDoc(doc(db, "receitas", ym));
}

// Projetos Futuros
export function createProject(payload) {
  return addDoc(collection(db, "projetos"), {
    ...payload,
    createdAt: serverTimestamp()
  });
}

export function removeProject(id) {
  return deleteDoc(doc(db, "projetos", id));
}

// Auditoria (Logs)
export function logActivity({ action, target, detail }) {
  const actor = getCurrentActorName();
  const nowStr = new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  return addDoc(collection(db, "logs"), {
    actor,
    action,
    target,
    detail,
    timestampLabel: nowStr,
    createdAt: serverTimestamp()
  }).catch((err) => {
    console.warn("Falha silenciosa ao gravar log:", err);
  });
}

export function listenLogs(callback, maxItems = 50) {
  const q = query(collection(db, "logs"), orderBy("createdAt", "desc"), limit(maxItems));
  return onSnapshot(q, (snapshot) => {
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(items);
  });
}
