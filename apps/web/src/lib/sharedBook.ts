import {
  arrayUnion,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';

export interface SharedBookEntry {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  authorName: string;
  authorUid: string;
}

export interface SharedBookDoc {
  id: string;
  name: string;
  ownerUid: string;
  memberUids: string[];
  memberNames: string[];
  entries: SharedBookEntry[];
  updatedAt: number;
}

const ACTIVE_BOOK_PREFIX = 'catatku_active_shared_book_v1_';

export function getSavedSharedBookId(userId: string | null): string {
  if (!userId) return '';
  try {
    return localStorage.getItem(`${ACTIVE_BOOK_PREFIX}${userId}`) || '';
  } catch {
    return '';
  }
}

export function setSavedSharedBookId(userId: string | null, bookId: string): void {
  if (!userId) return;
  try {
    if (bookId) localStorage.setItem(`${ACTIVE_BOOK_PREFIX}${userId}`, bookId);
    else localStorage.removeItem(`${ACTIVE_BOOK_PREFIX}${userId}`);
  } catch {
    // Ignore
  }
}

function generateBookCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function normalizeBookDoc(id: string, raw: Record<string, unknown>): SharedBookDoc {
  const entries = Array.isArray(raw.entries)
    ? (raw.entries as SharedBookEntry[]).filter((e) => e && typeof e.id === 'string')
    : [];
  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Dompet Bersama',
    ownerUid: typeof raw.ownerUid === 'string' ? raw.ownerUid : '',
    memberUids: Array.isArray(raw.memberUids) ? (raw.memberUids as string[]) : [],
    memberNames: Array.isArray(raw.memberNames) ? (raw.memberNames as string[]) : [],
    entries: entries.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export async function createSharedBook(params: {
  name: string;
  uid: string;
  displayName: string;
}): Promise<SharedBookDoc> {
  const code = generateBookCode();
  const ref = doc(db, 'shared_books', code);
  const next: SharedBookDoc = {
    id: code,
    name: params.name.trim() || 'Kas Bersama',
    ownerUid: params.uid,
    memberUids: [params.uid],
    memberNames: [params.displayName || 'Anggota'],
    entries: [],
    updatedAt: Date.now(),
  };
  await setDoc(ref, next);
  return next;
}

export async function joinSharedBookByCode(params: {
  code: string;
  uid: string;
  displayName: string;
}): Promise<SharedBookDoc> {
  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode) throw new Error('Masukkan kode undangan buku kas dulu.');
  const ref = doc(db, 'shared_books', cleanCode);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error(`Buku kas dengan kode "${cleanCode}" tidak ditemukan.`);
  await updateDoc(ref, {
    memberUids: arrayUnion(params.uid),
    memberNames: arrayUnion(params.displayName || 'Anggota'),
    updatedAt: Date.now(),
  });
  return normalizeBookDoc(cleanCode, snap.data() as Record<string, unknown>);
}

export function subscribeSharedBook(
  bookId: string,
  onData: (book: SharedBookDoc | null) => void,
): Unsubscribe {
  const ref = doc(db, 'shared_books', bookId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(normalizeBookDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    () => onData(null),
  );
}

export async function addSharedBookEntry(
  book: SharedBookDoc,
  entry: SharedBookEntry,
): Promise<void> {
  const ref = doc(db, 'shared_books', book.id);
  const nextEntries = [entry, ...book.entries].slice(0, 200);
  await updateDoc(ref, {
    entries: nextEntries,
    updatedAt: Date.now(),
  });
}

export async function removeSharedBookEntry(
  book: SharedBookDoc,
  entryId: string,
): Promise<void> {
  const ref = doc(db, 'shared_books', book.id);
  const nextEntries = book.entries.filter((e) => e.id !== entryId);
  await updateDoc(ref, {
    entries: nextEntries,
    updatedAt: Date.now(),
  });
}
