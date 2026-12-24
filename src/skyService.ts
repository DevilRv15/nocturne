import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  linkWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from './firebase';

export type ThemeId = 'obsidian' | 'kyoto' | 'velvet';
export type VesselId = 'lantern' | 'orb' | 'capsule' | 'crane';
export type CategoryId = '2026 Memory' | '2027 Wish' | 'Confession' | 'Midnight Toast';

export interface SkyDoc {
  slug: string;
  ownerUid: string;
  ownerName: string;
  prompt: string;
  theme: ThemeId;
  createdAt?: string | unknown;
}

export interface VesselDoc {
  id: string;
  vessel: VesselId;
  category: CategoryId;
  senderName: string;
  isAnonymous: boolean;
  createdAt?: string | unknown;
}

export interface MessageDoc {
  id: string;
  message: string;
  senderName: string;
  isAnonymous: boolean;
  category: CategoryId;
  createdAt?: string | unknown;
}

export function subscribeAuth(callback: (user: User | null) => void): Unsubscribe {
  if (!isFirebaseConfigured || !auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function ensureSignedIn(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return null;
  if (auth.currentUser) return auth.currentUser;
  const cred = await signInAnonymously(auth);
  return cred.user;
}

export async function connectGoogleAccount(): Promise<{ user: User | null; linked: boolean }> {
  if (!isFirebaseConfigured || !auth) return { user: null, linked: false };
  const current = auth.currentUser;
  if (current && current.isAnonymous) {
    try {
      const result = await linkWithPopup(current, googleProvider);
      return { user: result.user, linked: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
        const result = await signInWithPopup(auth, googleProvider);
        return { user: result.user, linked: false };
      }
      throw err;
    }
  }
  const result = await signInWithPopup(auth, googleProvider);
  return { user: result.user, linked: false };
}

export async function signOutAccount(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return;
  await signOut(auth);
  await signInAnonymously(auth);
}

export async function fetchMySkies(ownerUid: string): Promise<SkyDoc[]> {
  if (!isFirebaseConfigured || !db || !ownerUid) return [];
  const q = query(collection(db, 'skies'), where('ownerUid', '==', ownerUid));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as SkyDoc);
}

export async function fetchSkyBySlug(slug: string): Promise<SkyDoc | null> {
  if (!isFirebaseConfigured || !db || !slug) return null;
  const ref = doc(db, 'skies', slug);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as SkyDoc;
}

export function subscribeSky(
  slug: string,
  callback: (sky: SkyDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !slug) return () => {};
  const ref = doc(db, 'skies', slug);
  return onSnapshot(
    ref,
    (snap) => {
      callback(snap.exists() ? (snap.data() as SkyDoc) : null);
    },
    (err) => onError?.(err)
  );
}

export async function createSkyInDb(params: {
  slug: string;
  ownerName: string;
  prompt: string;
  theme: ThemeId;
}): Promise<SkyDoc> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured');
  }
  const user = await ensureSignedIn();
  if (!user) throw new Error('Unable to authenticate');

  // Ensure slug matches rules: lowercase alphanumeric + hyphen, 3..32 chars
  const baseSlug = params.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
  let finalSlug = baseSlug.length >= 3 ? baseSlug : `sky-${Math.floor(100 + Math.random() * 899)}`;

  const existing = await getDoc(doc(db, 'skies', finalSlug));
  if (existing.exists()) {
    finalSlug = `${finalSlug.slice(0, 24)}-${Math.floor(100 + Math.random() * 899)}`;
  }

  const skyData: SkyDoc = {
    slug: finalSlug,
    ownerUid: user.uid,
    ownerName: params.ownerName.trim().slice(0, 40),
    prompt: params.prompt.trim().slice(0, 120),
    theme: params.theme,
  };

  await setDoc(doc(db, 'skies', finalSlug), {
    ...skyData,
    createdAt: serverTimestamp(),
  });

  // Add one tasteful welcome lantern so the new sky feels alive immediately
  const welcomeRef = doc(collection(db, 'skies', finalSlug, 'vessels'));
  const batch = writeBatch(db);
  batch.set(welcomeRef, {
    vessel: 'lantern',
    category: 'Midnight Toast',
    senderName: 'nocturne ’27',
    isAnonymous: false,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'skies', finalSlug, 'messages', welcomeRef.id), {
    message: `Welcome to ${skyData.ownerName}’s Midnight Sky. Share your link so friends can release sealed lanterns, orbs, and letters — only you can read what’s written inside.`,
    senderName: 'nocturne ’27',
    isAnonymous: false,
    category: 'Midnight Toast',
    createdAt: serverTimestamp(),
  });
  await batch.commit();

  return skyData;
}

export async function updateSkyThemeInDb(slug: string, theme: ThemeId): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  await updateDoc(doc(db, 'skies', slug), { theme });
}

export async function submitWishInDb(
  slug: string,
  payload: {
    vessel: VesselId;
    category: CategoryId;
    senderName: string;
    isAnonymous: boolean;
    message: string;
  }
): Promise<string> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured');
  }
  await ensureSignedIn();

  const cleanSender = payload.isAnonymous
    ? 'Anonymous'
    : payload.senderName.trim().slice(0, 30) || 'A Friend';
  const cleanMessage = payload.message.trim().slice(0, 400);

  const vesselRef = doc(collection(db, 'skies', slug, 'vessels'));
  const messageRef = doc(db, 'skies', slug, 'messages', vesselRef.id);

  // Atomic batch write: public vessel metadata + strictly private message body
  const batch = writeBatch(db);
  batch.set(vesselRef, {
    vessel: payload.vessel,
    category: payload.category,
    senderName: cleanSender,
    isAnonymous: payload.isAnonymous,
    createdAt: serverTimestamp(),
  });
  batch.set(messageRef, {
    message: cleanMessage,
    senderName: cleanSender,
    isAnonymous: payload.isAnonymous,
    category: payload.category,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
  return vesselRef.id;
}

export function subscribeVessels(
  slug: string,
  callback: (vessels: VesselDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !slug) return () => {};
  const q = query(collection(db, 'skies', slug, 'vessels'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: VesselDoc[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VesselDoc, 'id'>),
      }));
      callback(items);
    },
    (err) => onError?.(err)
  );
}

// ONLY call when the authenticated user is the owner of this sky.
// Firestore rules strictly reject reads by anyone else.
export function subscribeOwnerMessages(
  slug: string,
  callback: (messages: Record<string, MessageDoc>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !slug) return () => {};
  const q = query(collection(db, 'skies', slug, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, MessageDoc> = {};
      snap.docs.forEach((d) => {
        map[d.id] = {
          id: d.id,
          ...(d.data() as Omit<MessageDoc, 'id'>),
        };
      });
      callback(map);
    },
    (err) => onError?.(err)
  );
}
