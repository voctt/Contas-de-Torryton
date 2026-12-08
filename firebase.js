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
  orderBy,
  limit,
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

export function getCurrentActorName() {
  const email = (auth.currentUser?.email || "").toLowerCase();
  if (!email) return "Sistema";
  if (email.includes("klapowsko") || email.includes("willian") || email.includes("voctt")) {
    return "Willian";
  }
  return "Ingred";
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
  const [expSnap, incSnap, projSnap, wedCritSnap, wedVenueSnap] = await Promise.all([
    getDocsFromServer(collection(db, "lancamentos")),
    getDocsFromServer(collection(db, "receitas")),
    getDocsFromServer(collection(db, "projetos")),
    getDocsFromServer(collection(db, "casamento_criterios")),
    getDocsFromServer(collection(db, "casamento_locais"))
  ]);

  const expenses = expSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const incomes = {};
  incSnap.docs.forEach((d) => {
    incomes[d.id] = d.data();
  });
  const projects = projSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const weddingCriteria = wedCritSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const weddingVenues = wedVenueSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return { expenses, incomes, projects, weddingCriteria, weddingVenues };
}

// CRUD Lançamentos
export function createExpense(payload) {
  return addDoc(collection(db, "lancamentos"), {
    ...payload,
    paidMonths: {},
    deductions: {},
    overrides: {},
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

// =========================================================
// MÓDULO INDEPENDENTE: CASAMENTO DE TORRYTON
// =========================================================

// CRUD Matriz de Critérios & Pesos
export function createWeddingCriterion(payload) {
  return addDoc(collection(db, "casamento_criterios"), {
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export function updateWeddingCriterion(id, payload) {
  return updateDoc(doc(db, "casamento_criterios", id), {
    ...payload,
    updatedAt: serverTimestamp()
  });
}

export function removeWeddingCriterion(id) {
  return deleteDoc(doc(db, "casamento_criterios", id));
}

// CRUD Locais Cotados
export function createWeddingVenue(payload) {
  return addDoc(collection(db, "casamento_locais"), {
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export function updateWeddingVenue(id, payload) {
  return updateDoc(doc(db, "casamento_locais", id), {
    ...payload,
    updatedAt: serverTimestamp()
  });
}

export function removeWeddingVenue(id) {
  return deleteDoc(doc(db, "casamento_locais", id));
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
