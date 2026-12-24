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

const VALID_THEMES: ReadonlySet<ThemeId> = new Set(['obsidian', 'kyoto', 'velvet']);
const VALID_VESSELS: ReadonlySet<VesselId> = new Set(['lantern', 'orb', 'capsule', 'crane']);
const VALID_CATEGORIES: ReadonlySet<CategoryId> = new Set([
    '2026 Memory',
    '2027 Wish',
    'Confession',
    'Midnight Toast',
]);

const BLOCK_TAG_REGEX =
    /<\s*(script|style|iframe|object|embed|svg|math|noscript|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const ANY_TAG_REGEX = /<!--[\s\S]*?-->|<\/?[a-z][^>]*>/gi;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Strips HTML tags, dangerous block tags, control chars, and stray angle brackets
 * so only safe plain text is stored or displayed.
 */
export function sanitizePlainText(
    input: string,
    options: { allowNewlines?: boolean; maxLength: number }
): string {
    if (typeof input !== 'string') return '';
    let clean = input.replace(CONTROL_CHARS_REGEX, '');

    // Repeat until stable to block nested payloads like <scr<script>ipt>
    let prev = '';
    let guard = 0;
    while (clean !== prev && guard < 10) {
        prev = clean;
        clean = clean.replace(BLOCK_TAG_REGEX, '').replace(ANY_TAG_REGEX, '');
        guard += 1;
    }

    // Remove stray < and > to block unclosed tags like "<img src=x onerror=alert(1)"
    clean = clean.replace(/[<>]/g, '');

    if (options.allowNewlines) {
        clean = clean
            .replace(/\r\n?/g, '\n')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n');
    } else {
        clean = clean.replace(/\s+/g, ' ');
    }

    return clean.trim().slice(0, options.maxLength);
}

function normalizeSkyDoc(raw: SkyDoc): SkyDoc {
    return {
        ...raw,
        ownerName: sanitizePlainText(raw.ownerName, { allowNewlines: false, maxLength: 40 }) || 'Friend',
        prompt: sanitizePlainText(raw.prompt, { allowNewlines: false, maxLength: 120 }),
        theme: VALID_THEMES.has(raw.theme) ? raw.theme : 'obsidian',
    };
}

function normalizeVesselDoc(id: string, raw: Omit<VesselDoc, 'id'>): VesselDoc {
    return {
        ...raw,
        id,
        vessel: VALID_VESSELS.has(raw.vessel) ? raw.vessel : 'lantern',
        category: VALID_CATEGORIES.has(raw.category) ? raw.category : '2027 Wish',
        senderName: raw.isAnonymous
            ? 'Anonymous'
            : sanitizePlainText(raw.senderName, { allowNewlines: false, maxLength: 30 }) || 'A Friend',
    };
}

function normalizeMessageDoc(id: string, raw: Omit<MessageDoc, 'id'>): MessageDoc {
    return {
        ...raw,
        id,
        message: sanitizePlainText(raw.message, { allowNewlines: true, maxLength: 400 }),
        category: VALID_CATEGORIES.has(raw.category) ? raw.category : '2027 Wish',
        senderName: raw.isAnonymous
            ? 'Anonymous'
            : sanitizePlainText(raw.senderName, { allowNewlines: false, maxLength: 30 }) || 'A Friend',
    };
}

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
        return () => { };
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
    return snap.docs.map((d) => normalizeSkyDoc(d.data() as SkyDoc));
}

export async function fetchSkyBySlug(slug: string): Promise<SkyDoc | null> {
    if (!isFirebaseConfigured || !db || !slug) return null;
    const ref = doc(db, 'skies', slug);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return normalizeSkyDoc(snap.data() as SkyDoc);
}

export function subscribeSky(
    slug: string,
    callback: (sky: SkyDoc | null) => void,
    onError?: (err: Error) => void
): Unsubscribe {
    if (!isFirebaseConfigured || !db || !slug) return () => { };
    const ref = doc(db, 'skies', slug);
    return onSnapshot(
        ref,
        (snap) => {
            callback(snap.exists() ? normalizeSkyDoc(snap.data() as SkyDoc) : null);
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

    const cleanOwnerName = sanitizePlainText(params.ownerName, {
        allowNewlines: false,
        maxLength: 40,
    });
    if (!cleanOwnerName) {
        throw new Error('Please enter a valid name without HTML tags.');
    }

    const cleanPrompt = sanitizePlainText(params.prompt, {
        allowNewlines: false,
        maxLength: 120,
    });
    const safeTheme: ThemeId = VALID_THEMES.has(params.theme) ? params.theme : 'obsidian';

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
        ownerName: cleanOwnerName,
        prompt: cleanPrompt,
        theme: safeTheme,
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
    if (!VALID_THEMES.has(theme)) return;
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

    const safeVessel: VesselId = VALID_VESSELS.has(payload.vessel) ? payload.vessel : 'lantern';
    const safeCategory: CategoryId = VALID_CATEGORIES.has(payload.category)
        ? payload.category
        : '2027 Wish';

    const cleanSender = payload.isAnonymous
        ? 'Anonymous'
        : sanitizePlainText(payload.senderName, { allowNewlines: false, maxLength: 30 }) || 'A Friend';

    // Note: your UI counter currently shows 0 / 320 while DB allows up to 400
    const cleanMessage = sanitizePlainText(payload.message, {
        allowNewlines: true,
        maxLength: 400,
    });

    if (!cleanMessage) {
        throw new Error('Please write a message using plain text (HTML tags are not allowed).');
    }

    const vesselRef = doc(collection(db, 'skies', slug, 'vessels'));
    const messageRef = doc(db, 'skies', slug, 'messages', vesselRef.id);

    const batch = writeBatch(db);
    batch.set(vesselRef, {
        vessel: safeVessel,
        category: safeCategory,
        senderName: cleanSender,
        isAnonymous: Boolean(payload.isAnonymous),
        createdAt: serverTimestamp(),
    });
    batch.set(messageRef, {
        message: cleanMessage,
        senderName: cleanSender,
        isAnonymous: Boolean(payload.isAnonymous),
        category: safeCategory,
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
    if (!isFirebaseConfigured || !db || !slug) return () => { };
    const q = query(collection(db, 'skies', slug, 'vessels'), orderBy('createdAt', 'asc'));
    return onSnapshot(
        q,
        (snap) => {
            const items: VesselDoc[] = snap.docs.map((d) =>
                normalizeVesselDoc(d.id, d.data() as Omit<VesselDoc, 'id'>)
            );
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
    if (!isFirebaseConfigured || !db || !slug) return () => { };
    const q = query(collection(db, 'skies', slug, 'messages'), orderBy('createdAt', 'asc'));
    return onSnapshot(
        q,
        (snap) => {
            const map: Record<string, MessageDoc> = {};
            snap.docs.forEach((d) => {
                map[d.id] = normalizeMessageDoc(d.id, d.data() as Omit<MessageDoc, 'id'>);
            });
            callback(map);
        },
        (err) => onError?.(err)
    );
}