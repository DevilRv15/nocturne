import React, {
    useState,
    useEffect,
    useLayoutEffect,
    useRef,
    useMemo,
    useCallback,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X,
    Check,
    Copy,
    ChevronLeft,
    ChevronRight,
    Lock,
    Plus,
    List,
    Sparkles,
    Volume2,
    VolumeX,
    ShieldCheck,
    LogOut,
} from 'lucide-react';
import { sound } from './audio';
import { isFirebaseConfigured } from './firebase';
import {
    connectGoogleAccount,
    createSkyInDb,
    ensureSignedIn,
    fetchMySkies,
    signOutAccount,
    subscribeAuth,
    subscribeOwnerMessages,
    subscribeSky,
    subscribeVessels,
    submitWishInDb,
    updateSkyThemeInDb,
    type CategoryId,
    type MessageDoc,
    type SkyDoc,
    type ThemeId,
    type VesselDoc,
    type VesselId,
} from './skyService';

// ============================================================================
// CONSTANTS, THEMES & EDITORIAL PRESETS
// ============================================================================

const STORAGE_KEY = 'nocturne_27_observatory_v1';
const UNLOCK_TIMESTAMP = new Date('2027-01-01T00:00:00+05:30').getTime();

interface ThemeConfig {
    id: ThemeId;
    name: string;
    skyTop: string;
    skyMid: string;
    skyHorizon: string;
    waterTop: string;
    waterBottom: string;
    accent: string;
    accentSoft: string;
    glow: string;
    secondaryGlow: string;
    ink: string;
    muted: string;
    hairline: string;
    dot: string;
    fireworkPalette: string[];
}

const THEMES: Record<ThemeId, ThemeConfig> = {
    obsidian: {
        id: 'obsidian',
        name: 'Obsidian & Gold',
        skyTop: '#050609',
        skyMid: '#0A0D14',
        skyHorizon: '#121621',
        waterTop: '#07090F',
        waterBottom: '#030407',
        accent: '#DFC28C',
        accentSoft: '#B99963',
        glow: '#E6B36A',
        secondaryGlow: '#C79652',
        ink: '#F4EFE6',
        muted: 'rgba(244, 239, 230, 0.56)',
        hairline: 'rgba(223, 194, 140, 0.18)',
        dot: '#DFC28C',
        fireworkPalette: ['#F6E7C8', '#DFC28C', '#C99B58', '#FFF4DC'],
    },
    kyoto: {
        id: 'kyoto',
        name: 'Kyoto Lanterns',
        skyTop: '#050811',
        skyMid: '#0A1124',
        skyHorizon: '#15203A',
        waterTop: '#070D1C',
        waterBottom: '#040710',
        accent: '#F3C47C',
        accentSoft: '#E8834A',
        glow: '#E8834A',
        secondaryGlow: '#C8D3E8',
        ink: '#F2F4F8',
        muted: 'rgba(242, 244, 248, 0.58)',
        hairline: 'rgba(243, 196, 124, 0.2)',
        dot: '#E8834A',
        fireworkPalette: ['#F3C47C', '#E8834A', '#D9E4F5', '#FFF0D6'],
    },
    velvet: {
        id: 'velvet',
        name: 'Velvet Soirée',
        skyTop: '#0A0507',
        skyMid: '#150A0F',
        skyHorizon: '#231119',
        waterTop: '#0E060A',
        waterBottom: '#060305',
        accent: '#E6B8A2',
        accentSoft: '#C58F79',
        glow: '#E6B8A2',
        secondaryGlow: '#D49A89',
        ink: '#F7EFEA',
        muted: 'rgba(247, 239, 234, 0.58)',
        hairline: 'rgba(230, 184, 162, 0.2)',
        dot: '#E6B8A2',
        fireworkPalette: ['#F5DCD0', '#E6B8A2', '#D49A89', '#FFF2EB'],
    },
};

const VESSELS: { id: VesselId; label: string; subtitle: string }[] = [
    { id: 'lantern', label: 'Silk Lantern', subtitle: 'Warm paper & ember' },
    { id: 'orb', label: 'Starlight Orb', subtitle: 'Astrolabe & core' },
    { id: 'capsule', label: 'Brass Capsule', subtitle: 'Sealed glass vial' },
    { id: 'crane', label: 'Paper Crane', subtitle: 'Gold-edged origami' },
];

const CATEGORIES: CategoryId[] = [
    '2026 Memory',
    '2027 Wish',
    'Confession',
    'Midnight Toast',
];

// Curated celestial arc coordinates (% of stage width/height) framing the central dial
// Carefully avoids the central typography zone (x: 30-70%, y: 26-66%)
const CELESTIAL_SLOTS = [
    { x: 14, y: 24, scale: 1.04 },
    { x: 84, y: 22, scale: 1.06 },
    { x: 24, y: 16, scale: 0.92 },
    { x: 74, y: 15, scale: 0.94 },
    { x: 11, y: 46, scale: 0.96 },
    { x: 88, y: 44, scale: 0.98 },
    { x: 21, y: 60, scale: 0.9 },
    { x: 78, y: 59, scale: 0.92 },
    { x: 50, y: 12, scale: 0.9 },
    { x: 35, y: 14, scale: 0.86 },
    { x: 64, y: 14, scale: 0.88 },
    { x: 8, y: 33, scale: 0.84 },
    { x: 92, y: 31, scale: 0.85 },
    { x: 16, y: 66, scale: 0.86 },
    { x: 84, y: 66, scale: 0.86 },
];

// Dedicated mobile peripheral slots (strictly above/below the center hero text zone)
const MOBILE_CELESTIAL_SLOTS = [
    { x: 18, y: 22, scale: 0.9 },
    { x: 82, y: 21, scale: 0.92 },
    { x: 50, y: 19, scale: 0.84 },
    { x: 16, y: 74, scale: 0.86 },
    { x: 84, y: 73, scale: 0.86 },
    { x: 34, y: 26, scale: 0.78 },
    { x: 66, y: 25, scale: 0.8 },
    { x: 34, y: 76, scale: 0.78 },
    { x: 66, y: 76, scale: 0.78 },
    { x: 10, y: 30, scale: 0.74 },
    { x: 90, y: 29, scale: 0.74 },
    { x: 50, y: 78, scale: 0.76 },
];

interface LocalKeepsake {
    id: string;
    vessel: VesselId;
    category: CategoryId;
    senderName: string;
    isAnonymous: boolean;
    message: string;
    hasPrivateMessage?: boolean;
    createdAt?: string | unknown;
}

interface LocalSky {
    slug: string;
    ownerUid?: string;
    ownerName: string;
    prompt: string;
    theme: ThemeId;
    createdAt?: string | unknown;
    keepsakes: LocalKeepsake[];
}

const INITIAL_SKIES: Record<string, LocalSky> = {
    kabir27: {
        slug: 'kabir27',
        ownerName: 'Kabir',
        prompt: 'Leave a 2026 memory, a quiet confession, or a toast for 2027.',
        theme: 'obsidian',
        createdAt: '2026-12-24T10:00:00+05:30',
        keepsakes: [
            {
                id: 'k-1',
                vessel: 'lantern',
                category: '2026 Memory',
                senderName: 'Ananya',
                isAnonymous: false,
                message:
                    'Driving back from Rishikesh with the windows down at 3 AM while your terrible 2000s playlist somehow fixed everyone’s mood. Still my favorite three hours of 2026.',
                createdAt: '2026-12-24T10:12:00+05:30',
            },
            {
                id: 'k-2',
                vessel: 'orb',
                category: '2027 Wish',
                senderName: 'Rohan',
                isAnonymous: false,
                message:
                    'May 2027 bring you calmer Mondays, a project you are genuinely obsessed with, and at least one trip where nobody checks their phone for forty-eight hours.',
                createdAt: '2026-12-24T10:25:00+05:30',
            },
            {
                id: 'k-3',
                vessel: 'capsule',
                category: 'Confession',
                senderName: 'Meera',
                isAnonymous: false,
                message:
                    'Small confession before the year closes: I was the one who accidentally left your favorite paperback on the café table in October. Bought you a fresh hardcover for January.',
                createdAt: '2026-12-24T10:40:00+05:30',
            },
            {
                id: 'k-4',
                vessel: 'crane',
                category: '2027 Wish',
                senderName: 'Anonymous',
                isAnonymous: true,
                message:
                    'You have a rare way of making people feel quietly understood without ever making a spectacle of it. I hope 2027 returns that exact kindness to you tenfold.',
                createdAt: '2026-12-24T11:02:00+05:30',
            },
            {
                id: 'k-5',
                vessel: 'lantern',
                category: 'Midnight Toast',
                senderName: 'Siddharth',
                isAnonymous: false,
                message:
                    'To surviving two brutal product launches, four hundred cups of filter coffee, and still finding time to laugh about nothing on Friday nights. Cheers to XXVII, brother.',
                createdAt: '2026-12-24T11:18:00+05:30',
            },
            {
                id: 'k-6',
                vessel: 'capsule',
                category: '2026 Memory',
                senderName: 'Dev',
                isAnonymous: false,
                message:
                    'That monsoon evening on the terrace when the power went out and we ended up talking until 2 AM about where we’d be in five years. Grateful to have you in my corner.',
                createdAt: '2026-12-24T11:34:00+05:30',
            },
            {
                id: 'k-7',
                vessel: 'crane',
                category: 'Confession',
                senderName: 'Anonymous',
                isAnonymous: true,
                message:
                    'Every time you said "let’s just figure it out tomorrow" this year, it actually pulled me out of a spiral. Thank you for being steadier than you realize.',
                createdAt: '2026-12-24T11:50:00+05:30',
            },
            {
                id: 'k-8',
                vessel: 'orb',
                category: 'Midnight Toast',
                senderName: 'Tara',
                isAnonymous: false,
                message:
                    'Here is to fewer overthought texts, bolder creative leaps, and finally framing those film photos from Ladakh. Happy New Year, Kabir.',
                createdAt: '2026-12-24T12:08:00+05:30',
            },
            {
                id: 'k-9',
                vessel: 'lantern',
                category: '2027 Wish',
                senderName: 'Vikram',
                isAnonymous: false,
                message:
                    'Wishing you a year that feels unhurried, deeply rewarding, and full of long dinners with the people who matter most.',
                createdAt: '2026-12-24T12:22:00+05:30',
            },
        ],
    },
};

// ============================================================================
// PLAIN-TEXT SANITIZER (BLOCKS HTML / SCRIPT / TAG INJECTION)
// ============================================================================

const BLOCK_TAG_REGEX =
    /<\s*(script|style|iframe|object|embed|svg|math|noscript|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const ANY_TAG_REGEX = /<!--[\s\S]*?-->|<\/?[a-z][^>]*>/gi;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function sanitizePlainText(
    input: string,
    maxLength: number,
    allowNewlines = false
): string {
    if (typeof input !== 'string') return '';
    let clean = input.replace(CONTROL_CHARS_REGEX, '');
    let prev = '';
    let guard = 0;
    while (clean !== prev && guard < 10) {
        prev = clean;
        clean = clean.replace(BLOCK_TAG_REGEX, '').replace(ANY_TAG_REGEX, '');
        guard += 1;
    }
    clean = clean.replace(/[<>]/g, '');
    if (allowNewlines) {
        clean = clean
            .replace(/\r\n?/g, '\n')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n');
    } else {
        clean = clean.replace(/\s+/g, ' ');
    }
    return clean.trim().slice(0, maxLength);
}

// ============================================================================
// STORAGE & HELPERS
// ============================================================================

function loadState(): {
    skies: Record<string, LocalSky>;
    openedIds: Record<string, boolean>;
} {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { skies: INITIAL_SKIES, openedIds: {} };
        const parsed = JSON.parse(raw);
        return {
            skies:
                parsed.skies && Object.keys(parsed.skies).length > 0
                    ? parsed.skies
                    : INITIAL_SKIES,
            openedIds: parsed.openedIds || {},
        };
    } catch {
        return { skies: INITIAL_SKIES, openedIds: {} };
    }
}

function saveState(
    skies: Record<string, LocalSky>,
    openedIds: Record<string, boolean>
) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ skies, openedIds }));
    } catch {
        // ignore quota errors
    }
}

function createSlug(): string {
    const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
    const length = 12;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const bytes = new Uint8Array(length);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => chars[b % chars.length]).join('');
    }
    return Array.from(
        { length },
        () => chars[Math.floor(Math.random() * chars.length)]
    ).join('');
}

function setSkyUrl(slug: string) {
    try {
        const url = new URL(window.location.href);
        url.searchParams.delete('sky');
        url.searchParams.set('s', slug);
        window.history.replaceState({}, '', url.toString());
    } catch {
        // ignore
    }
}

// ============================================================================
// BESPOKE SVG VESSEL ARTWORK (4 LUXURY ARTIFACTS)
// ============================================================================

function VesselArtwork({
    vessel,
    theme,
    isUnlocked = false,
    isOpened = false,
    size = 46,
}: {
    vessel: VesselId;
    theme: ThemeConfig;
    isUnlocked?: boolean;
    isOpened?: boolean;
    size?: number;
}) {
    const accent = theme.accent;
    const glow = theme.glow;
    const soft = theme.accentSoft;

    return (
        <svg
            width={size}
            height={size * 1.25}
            viewBox="-30 -36 60 76"
            className="overflow-visible select-none"
            aria-hidden="true"
        >
            {/* Ambient aura */}
            <circle
                cx="0"
                cy="0"
                r={isUnlocked ? 24 : 18}
                fill={glow}
                opacity={isUnlocked ? 0.2 : 0.11}
            />

            {vessel === 'lantern' && (
                <g>
                    {/* Silk paper lantern body */}
                    <path
                        d="M -11 -16 C -16 -6, -15 9, -8 17 L 8 17 C 15 9, 16 -6, 11 -16 Z"
                        fill={glow}
                        fillOpacity="0.28"
                        stroke={accent}
                        strokeWidth="1"
                    />
                    {/* Inner warm candle core */}
                    <ellipse
                        cx="0"
                        cy="4"
                        rx="6.5"
                        ry="9.5"
                        fill={accent}
                        opacity="0.58"
                        className="nc-flicker"
                    />
                    <ellipse cx="0" cy="8" rx="3" ry="4.5" fill="#FFF7E2" opacity="0.85" />
                    {/* Delicate bamboo ribs */}
                    <path
                        d="M -5 -16 C -8 -5, -8 7, -4 17"
                        fill="none"
                        stroke={accent}
                        strokeWidth="0.6"
                        opacity="0.55"
                    />
                    <path
                        d="M 5 -16 C 8 -5, 8 7, 4 17"
                        fill="none"
                        stroke={accent}
                        strokeWidth="0.6"
                        opacity="0.55"
                    />
                    <line
                        x1="0"
                        y1="-16"
                        x2="0"
                        y2="17"
                        stroke={accent}
                        strokeWidth="0.5"
                        opacity="0.4"
                    />
                    {/* Top & bottom brass rims */}
                    <ellipse
                        cx="0"
                        cy="-16"
                        rx="11"
                        ry="2.4"
                        fill="none"
                        stroke={accent}
                        strokeWidth="0.9"
                    />
                    <ellipse
                        cx="0"
                        cy="17"
                        rx="8"
                        ry="1.8"
                        fill="none"
                        stroke={accent}
                        strokeWidth="0.9"
                    />
                    {/* Rising micro-embers */}
                    <circle
                        cx="-4"
                        cy="23"
                        r="0.9"
                        fill={accent}
                        opacity="0.7"
                        className="nc-ember"
                    />
                    <circle
                        cx="3"
                        cy="27"
                        r="0.7"
                        fill={accent}
                        opacity="0.55"
                        className="nc-ember"
                        style={{ animationDelay: '0.8s' }}
                    />
                </g>
            )}

            {vessel === 'orb' && (
                <g>
                    {/* Outer brushed-gold astrolabe ring */}
                    <circle
                        cx="0"
                        cy="0"
                        r="15.5"
                        fill="none"
                        stroke={accent}
                        strokeWidth="0.85"
                        opacity="0.85"
                    />
                    {/* Tilted orbital ellipses */}
                    <ellipse
                        cx="0"
                        cy="0"
                        rx="15.5"
                        ry="6.5"
                        transform="rotate(-28)"
                        fill="none"
                        stroke={soft}
                        strokeWidth="0.7"
                        opacity="0.7"
                    />
                    <ellipse
                        cx="0"
                        cy="0"
                        rx="15.5"
                        ry="6.5"
                        transform="rotate(34)"
                        fill="none"
                        stroke={accent}
                        strokeWidth="0.6"
                        opacity="0.5"
                    />
                    {/* Cardinal micro-ticks */}
                    <line x1="0" y1="-18.5" x2="0" y2="-15.5" stroke={accent} strokeWidth="0.8" />
                    <line x1="0" y1="15.5" x2="0" y2="18.5" stroke={accent} strokeWidth="0.8" />
                    {/* Glowing star core */}
                    <path
                        d="M 0 -7 L 1.6 -1.6 L 7 0 L 1.6 1.6 L 0 7 L -1.6 1.6 L -7 0 L -1.6 -1.6 Z"
                        fill="#FFF6DF"
                        opacity="0.92"
                        className="nc-flicker"
                    />
                </g>
            )}

            {vessel === 'capsule' && (
                <g transform="rotate(14)">
                    {/* Glass vial body */}
                    <rect
                        x="-6"
                        y="-18"
                        width="12"
                        height="36"
                        rx="6"
                        fill={glow}
                        fillOpacity="0.16"
                        stroke={accent}
                        strokeWidth="0.95"
                    />
                    {/* Brass top & bottom caps */}
                    <path
                        d="M -6 -11 L -6 -13 A 6 6 0 0 1 6 -13 L 6 -11 Z"
                        fill={accent}
                        opacity="0.78"
                    />
                    <path
                        d="M -6 11 L -6 13 A 6 6 0 0 0 6 13 L 6 11 Z"
                        fill={accent}
                        opacity="0.78"
                    />
                    {/* Rolled parchment scroll inside */}
                    <rect
                        x="-2.6"
                        y="-8.5"
                        width="5.2"
                        height="17"
                        rx="1.5"
                        fill="#F5ECD9"
                        opacity="0.72"
                    />
                    {/* Wax band */}
                    <rect
                        x="-6.4"
                        y="-2"
                        width="12.8"
                        height="4"
                        rx="1"
                        fill={soft}
                        opacity="0.9"
                    />
                    {/* Fine specular glass highlight */}
                    <line
                        x1="-3.5"
                        y1="-9"
                        x2="-3.5"
                        y2="9"
                        stroke="#FFFFFF"
                        strokeWidth="0.6"
                        opacity="0.45"
                    />
                </g>
            )}

            {vessel === 'crane' && (
                <g>
                    {/* Minimalist geometric gold-edged origami crane */}
                    {/* Back wing */}
                    <polygon
                        points="-2,-2 16,-14 6,2"
                        fill={glow}
                        fillOpacity="0.24"
                        stroke={accent}
                        strokeWidth="0.85"
                        strokeLinejoin="round"
                    />
                    {/* Body */}
                    <polygon
                        points="-12,4 2,-4 10,4 -2,9"
                        fill={accent}
                        fillOpacity="0.28"
                        stroke={accent}
                        strokeWidth="0.95"
                        strokeLinejoin="round"
                    />
                    {/* Neck & head */}
                    <polyline
                        points="-10,3 -16,-7 -20,-5"
                        fill="none"
                        stroke={accent}
                        strokeWidth="1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    {/* Front wing */}
                    <polygon
                        points="-4,2 10,-10 18,-2 2,5"
                        fill="#FFF5E1"
                        fillOpacity="0.2"
                        stroke={accent}
                        strokeWidth="0.95"
                        strokeLinejoin="round"
                    />
                    {/* Tail */}
                    <line x1="9" y1="3" x2="17" y2="-4" stroke={accent} strokeWidth="0.9" />
                </g>
            )}

            {/* Unread indicator dot once unlocked */}
            {isUnlocked && !isOpened && (
                <circle cx="14" cy="-16" r="2.6" fill="#FFF4D6" className="nc-pulse" />
            )}
        </svg>
    );
}

// ============================================================================
// PRECISION SWISS ASTRONOMICAL MIDNIGHT DIAL
// ============================================================================

function AstronomicalDial({
    theme,
    isUnlocked,
}: {
    theme: ThemeConfig;
    isUnlocked: boolean;
}) {
    const ticks = useMemo(() => Array.from({ length: 72 }, (_, i) => i * 5), []);

    return (
        <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center">
            <svg
                viewBox="0 0 560 560"
                className="w-[270px] h-[270px] sm:w-[460px] sm:h-[460px] md:w-[530px] md:h-[530px] overflow-visible"
                aria-hidden="true"
            >
                <defs>
                    <radialGradient id="dialHalo" cx="50%" cy="50%" r="50%">
                        <stop
                            offset="0%"
                            stopColor={theme.glow}
                            stopOpacity={isUnlocked ? '0.18' : '0.07'}
                        />
                        <stop offset="62%" stopColor={theme.glow} stopOpacity="0.02" />
                        <stop offset="100%" stopColor={theme.glow} stopOpacity="0" />
                    </radialGradient>
                </defs>

                {/* Soft luminous halo */}
                <circle
                    cx="280"
                    cy="280"
                    r="248"
                    fill="url(#dialHalo)"
                    className="transition-all duration-1000"
                />

                {/* Slowly rotating outer precision ring */}
                <g className="nc-spin-slow">
                    <circle
                        cx="280"
                        cy="280"
                        r="232"
                        fill="none"
                        stroke={theme.accent}
                        strokeWidth="0.6"
                        opacity="0.22"
                    />
                    <circle
                        cx="280"
                        cy="280"
                        r="218"
                        fill="none"
                        stroke={theme.accent}
                        strokeWidth="0.5"
                        strokeDasharray="2 7"
                        opacity="0.24"
                    />
                    {ticks.map((deg) => {
                        const isMajor = deg % 30 === 0;
                        const r1 = isMajor ? 221 : 226;
                        const r2 = 232;
                        const rad = (deg * Math.PI) / 180;
                        return (
                            <line
                                key={deg}
                                x1={280 + r1 * Math.cos(rad)}
                                y1={280 + r1 * Math.sin(rad)}
                                x2={280 + r2 * Math.cos(rad)}
                                y2={280 + r2 * Math.sin(rad)}
                                stroke={theme.accent}
                                strokeWidth={isMajor ? '0.9' : '0.5'}
                                opacity={isMajor ? '0.45' : '0.2'}
                            />
                        );
                    })}
                </g>

                {/* Counter-rotating inner orbital arc */}
                <g className="nc-spin-reverse">
                    <circle
                        cx="280"
                        cy="280"
                        r="176"
                        fill="none"
                        stroke={theme.accent}
                        strokeWidth="0.5"
                        strokeDasharray="90 44 18 44"
                        opacity="0.2"
                    />
                </g>

                {/* Stationary Roman Numerals: XXVI (left) & XXVII (right) */}
                <text
                    x="36"
                    y="284"
                    textAnchor="middle"
                    fill={theme.accent}
                    fontSize="10"
                    letterSpacing="3"
                    opacity="0.45"
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                    XXVI
                </text>
                <text
                    x="524"
                    y="284"
                    textAnchor="middle"
                    fill={theme.accent}
                    fontSize="10"
                    letterSpacing="3"
                    opacity={isUnlocked ? '0.9' : '0.45'}
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                    XXVII
                </text>

                {/* Fine north/south zenith markers */}
                <line
                    x1="280"
                    y1="36"
                    x2="280"
                    y2="52"
                    stroke={theme.accent}
                    strokeWidth="0.7"
                    opacity="0.35"
                />
                <line
                    x1="280"
                    y1="508"
                    x2="280"
                    y2="524"
                    stroke={theme.accent}
                    strokeWidth="0.7"
                    opacity="0.35"
                />
            </svg>
        </div>
    );
}

// ============================================================================
// FINE-GOLD WILLOW FIREWORKS & CHAMPAGNE EMBERS (HTML5 CANVAS)
// ============================================================================

function WillowFireworksCanvas({
    active,
    palette,
}: {
    active: boolean;
    palette: string[];
}) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        if (!active) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        let rafId: number;

        const resize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };
        resize();
        window.addEventListener('resize', resize);

        let particles: {
            x: number;
            y: number;
            px: number;
            py: number;
            vx: number;
            vy: number;
            alpha: number;
            decay: number;
            color: string;
            width: number;
        }[] = [];

        const spawnWillow = (x: number, y: number, count = 56) => {
            const color = palette[Math.floor(Math.random() * palette.length)];
            for (let i = 0; i < count; i++) {
                const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
                const speed = 0.9 + Math.random() * 3.4;
                particles.push({
                    x,
                    y,
                    px: x,
                    py: y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 0.45,
                    alpha: 0.92,
                    decay: 0.0075 + Math.random() * 0.007,
                    color,
                    width: 0.7 + Math.random() * 0.9,
                });
            }
        };

        // Opening midnight salvo
        spawnWillow(canvas.width * 0.24, canvas.height * 0.24, 62);
        const t1 = setTimeout(
            () => spawnWillow(canvas.width * 0.76, canvas.height * 0.2, 62),
            420
        );
        const t2 = setTimeout(
            () => spawnWillow(canvas.width * 0.5, canvas.height * 0.16, 70),
            900
        );

        let frame = 0;
        const loop = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            frame++;

            if (frame % 130 === 0) {
                spawnWillow(
                    canvas.width * (0.15 + Math.random() * 0.7),
                    canvas.height * (0.12 + Math.random() * 0.28),
                    46
                );
            }

            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                p.px = p.x;
                p.py = p.y;
                p.x += p.vx;
                p.y += p.vy;
                p.vx *= 0.985;
                p.vy = p.vy * 0.985 + 0.028;
                p.alpha -= p.decay;

                if (p.alpha > 0) {
                    ctx.save();
                    ctx.globalAlpha = Math.max(0, p.alpha);
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = p.width;
                    ctx.beginPath();
                    ctx.moveTo(p.px, p.py);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            particles = particles.filter((p) => p.alpha > 0);
            rafId = requestAnimationFrame(loop);
        };

        loop();

        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', resize);
        };
    }, [active, palette]);

    if (!active) return null;

    return (
        <canvas
            ref={canvasRef}
            className="fixed inset-0 pointer-events-none z-10 opacity-80"
            aria-hidden="true"
        />
    );
}

// ============================================================================
// WAX SEAL EMBLEM FOR OPENED LETTER
// ============================================================================

function WaxSealEmblem({ color }: { color: string }) {
    return (
        <svg width="46" height="46" viewBox="0 0 52 52" className="shrink-0">
            <path
                d="M26 4 C31 4, 34 7, 39 8 C44 9, 46 13, 47 18 C48 23, 50 26, 48 31 C46 36, 45 40, 40 43 C36 46, 31 48, 26 48 C21 48, 16 46, 12 43 C7 40, 6 36, 4 31 C2 26, 4 23, 5 18 C6 13, 8 9, 13 8 C18 7, 21 4, 26 4 Z"
                fill={color}
                opacity="0.92"
            />
            <circle
                cx="26"
                cy="26"
                r="15"
                fill="none"
                stroke="#F8F1E3"
                strokeWidth="0.7"
                opacity="0.55"
            />
            <text
                x="26"
                y="30"
                textAnchor="middle"
                fill="#F8F1E3"
                fontSize="12"
                fontStyle="italic"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
                ’27
            </text>
        </svg>
    );
}

// ============================================================================
// SINGLE-MOTION FOLD & FLIGHT: FORM -> EXACT VESSEL SHAPE -> SKY SLOT
// (Pure rAF + GPU transform/clip-path, zero blur filters, zero React re-renders)
// ============================================================================

interface ReleaseCeremonyPayload {
    id: string;
    vessel: VesselId;
    ownerName: string;
    messagePreview: string;
    fromRect: { left: number; top: number; width: number; height: number };
    targetX: number;
    targetY: number;
    targetScale: number;
    endSize: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOutCubic = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

// Equal 8-point polygons so clip-path interpolates silky-smoothly
const RECT_POLY: [number, number][] = [
    [0, 0],
    [50, 0],
    [100, 0],
    [100, 50],
    [100, 100],
    [50, 100],
    [0, 100],
    [0, 50],
];
const LANTERN_POLY: [number, number][] = [
    [18, 4],
    [50, 2],
    [82, 4],
    [96, 40],
    [80, 96],
    [50, 98],
    [20, 96],
    [4, 40],
];
const CRANE_POLY: [number, number][] = [
    [50, 4],
    [74, 24],
    [97, 46],
    [73, 70],
    [50, 95],
    [27, 70],
    [3, 46],
    [27, 24],
];

function lerpPoly(
    from: [number, number][],
    to: [number, number][],
    t: number
): string {
    const pts = from.map(
        ([x, y], i) =>
            `${lerp(x, to[i][0], t).toFixed(2)}% ${lerp(y, to[i][1], t).toFixed(2)}%`
    );
    return `polygon(${pts.join(', ')})`;
}

const FLIGHT_SPARKS = Array.from({ length: 10 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 10 + 0.15;
    const dist = 56 + (i % 3) * 26;
    return {
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 14,
        size: i % 2 === 0 ? 3.5 : 2.2,
    };
});

function VesselFoldFlight({
    ceremony,
    theme,
    slotCoordsRef,
    onComplete,
}: {
    ceremony: ReleaseCeremonyPayload | null;
    theme: ThemeConfig;
    slotCoordsRef: React.MutableRefObject<
        Map<string, { x: number; y: number; scale: number }>
    >;
    onComplete: () => void;
}) {
    const backdropRef = useRef<HTMLDivElement | null>(null);
    const shellRef = useRef<HTMLDivElement | null>(null);
    const ghostRef = useRef<HTMLDivElement | null>(null);
    const foldGlowRef = useRef<HTMLDivElement | null>(null);
    const vesselRef = useRef<HTMLDivElement | null>(null);
    const auraRef = useRef<HTMLDivElement | null>(null);
    const ringRef = useRef<HTMLDivElement | null>(null);
    const haloRef = useRef<HTMLDivElement | null>(null);
    const sparkRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;

    useLayoutEffect(() => {
        if (!ceremony) return;

        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced) {
            onCompleteRef.current();
            return;
        }

        const { fromRect, vessel, endSize, targetScale, id } = ceremony;
        const fromW = Math.max(240, fromRect.width);
        const fromH = Math.max(260, fromRect.height);
        const startCx = fromRect.left + fromRect.width / 2;
        const startCy = fromRect.top + fromRect.height / 2;

        // Render SVG at 2x size and scale down so vector edges stay razor-sharp
        const baseSize = endSize * 2;
        const heroScale = endSize < 38 ? 1.16 : 1.06;
        const restScale = 0.5 * targetScale;
        const targetVisualW = baseSize * heroScale;
        const minSquare = Math.min(fromW, fromH);

        const DURATION_MS = 1850;
        const startTime = performance.now();
        let rafId = 0;
        let finished = false;

        const applyFrame = (t: number) => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const live = slotCoordsRef.current.get(id);
            const endX = ((live ? live.x : ceremony.targetX) / 100) * vw;
            const endY = ((live ? live.y : ceremony.targetY) / 100) * vh;
            const liveRestScale = 0.5 * (live ? live.scale : targetScale);

            const dx = endX - startCx;
            const dy = endY - startCy;
            const ctrlX = startCx + dx * 0.24 + (dx >= 0 ? -48 : 48);
            const ctrlY = Math.min(startCy, endY) - Math.max(72, Math.abs(dx) * 0.22);

            // Overlapping fold (0 -> 0.38) & flight (0.30 -> 1.0) = ONE unbroken motion
            const f = easeInOutCubic(clamp01(t / 0.38));
            const u = easeInOutCubic(clamp01((t - 0.3) / 0.7));
            const invU = 1 - u;

            const cx = invU * invU * startCx + 2 * invU * u * ctrlX + u * u * endX;
            const cy = invU * invU * startCy + 2 * invU * u * ctrlY + u * u * endY;
            const liftY = -12 * Math.sin(clamp01(t / 0.38) * Math.PI * 0.5) * (1 - u);
            const drawY = cy + liftY;

            // 1. Backdrop fades smoothly as the sky opens around the folding card
            if (backdropRef.current) {
                const bgAlpha = 0.75 * (1 - easeOutCubic(clamp01((t - 0.04) / 0.32)));
                backdropRef.current.style.opacity = bgAlpha.toFixed(3);
            }

            // 2. Card shell folds cleanly into the selected vessel's exact silhouette
            if (shellRef.current) {
                const tx = cx - fromW / 2;
                const ty = drawY - fromH / 2;
                let sx = 1;
                let sy = 1;
                let rot = 0;
                let rotX = 0;
                let rotY = 0;
                let clipPath = 'inset(0% 0% 0% 0% round 2px)';

                if (vessel === 'orb') {
                    const insetY = ((fromH - minSquare) / (2 * fromH)) * 100 * f;
                    const insetX = ((fromW - minSquare) / (2 * fromW)) * 100 * f;
                    const rad = lerp(2, minSquare / 2, f);
                    clipPath = `inset(${insetY.toFixed(2)}% ${insetX.toFixed(2)}% ${insetY.toFixed(2)}% ${insetX.toFixed(2)}% round ${rad.toFixed(1)}px)`;
                    sx = lerp(1, targetVisualW / minSquare, f);
                    sy = sx;
                    rot = 26 * f;
                } else if (vessel === 'capsule') {
                    const insetX = 24 * f;
                    const insetY = 4 * f;
                    const rad = lerp(2, 999, f);
                    clipPath = `inset(${insetY.toFixed(2)}% ${insetX.toFixed(2)}% ${insetY.toFixed(2)}% ${insetX.toFixed(2)}% round ${rad.toFixed(1)}px)`;
                    sx = lerp(1, (targetVisualW * 0.45) / (fromW * 0.52), f);
                    sy = lerp(1, (targetVisualW * 1.02) / (fromH * 0.92), f);
                    rot = 14 * f;
                } else if (vessel === 'crane') {
                    clipPath = lerpPoly(RECT_POLY, CRANE_POLY, f);
                    sx = lerp(1, (targetVisualW * 1.06) / fromW, f);
                    sy = lerp(1, (targetVisualW * 1.04) / fromH, f);
                    rotX = 24 * Math.sin(f * Math.PI);
                    rotY = -16 * Math.sin(f * Math.PI);
                    rot = (dx >= 0 ? 10 : -10) * f;
                } else {
                    // Silk Lantern
                    clipPath = lerpPoly(RECT_POLY, LANTERN_POLY, f);
                    sx = lerp(1, (targetVisualW * 0.92) / fromW, f);
                    sy = lerp(1, (targetVisualW * 1.18) / fromH, f);
                    rot = (dx >= 0 ? 3 : -3) * Math.sin(f * Math.PI);
                }

                const shellOpacity = 1 - easeInOutCubic(clamp01((t - 0.27) / 0.15));
                shellRef.current.style.clipPath = clipPath;
                shellRef.current.style.opacity = shellOpacity.toFixed(3);
                shellRef.current.style.transform =
                    vessel === 'crane'
                        ? `perspective(1000px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
                        : `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
            }

            // 3. Ghost form content fades cleanly right at the start of the fold
            if (ghostRef.current) {
                const gP = clamp01(t / 0.15);
                ghostRef.current.style.opacity = (1 - easeOutCubic(gP)).toFixed(3);
                ghostRef.current.style.transform = `scale(${lerp(1, 0.92, gP).toFixed(4)})`;
            }

            // 4. Tactile gold crease sheen & border flash during fold
            if (foldGlowRef.current) {
                const pGlow = Math.sin(clamp01((t - 0.04) / 0.34) * Math.PI);
                foldGlowRef.current.style.opacity = (pGlow * 0.92).toFixed(3);
            }

            // 5. Crisp SVG Vessel cross-fades in seamlessly & flies smoothly to exact slot
            const vOpacity = easeOutCubic(clamp01((t - 0.2) / 0.16));
            const bloom = easeOutCubic(clamp01((t - 0.18) / 0.2));
            const vScale =
                t < 0.38
                    ? lerp(heroScale * 0.72, heroScale, bloom)
                    : lerp(
                        heroScale,
                        liveRestScale || restScale,
                        easeInOutCubic(clamp01((t - 0.38) / 0.62))
                    );
            const vTilt = Math.sin(u * Math.PI) * (dx >= 0 ? 7 : -7);

            if (vesselRef.current) {
                vesselRef.current.style.opacity = vOpacity.toFixed(3);
                vesselRef.current.style.transform = `translate3d(${cx.toFixed(2)}px, ${drawY.toFixed(2)}px, 0) rotate(${vTilt.toFixed(2)}deg) scale(${vScale.toFixed(4)})`;
            }

            // 6. Zero-blur soft radial aura trailing the vessel
            if (auraRef.current) {
                const auraP = Math.sin(clamp01((t - 0.08) / 0.88) * Math.PI);
                const auraScale =
                    lerp(0.85, 1.35, Math.sin(clamp01(t / 0.55) * Math.PI * 0.5)) *
                    (1 - u * 0.45);
                auraRef.current.style.opacity = (auraP * 0.68).toFixed(3);
                auraRef.current.style.transform = `translate3d(${cx.toFixed(2)}px, ${drawY.toFixed(2)}px, 0) scale(${auraScale.toFixed(3)})`;
            }

            // 7. Delicate gold ignition ring expanding from the fold center
            if (ringRef.current) {
                const rP = clamp01((t - 0.16) / 0.34);
                ringRef.current.style.opacity = (
                    rP > 0 && rP < 1 ? (1 - rP) * 0.7 : 0
                ).toFixed(3);
                ringRef.current.style.transform = `translate3d(${startCx.toFixed(2)}px, ${(startCy - 6).toFixed(2)}px, 0) scale(${lerp(0.35, 2.2, easeOutCubic(rP)).toFixed(3)})`;
            }

            // 8. Fine stardust release sparks
            const sP = clamp01((t - 0.14) / 0.42);
            const sAlpha = sP > 0 && sP < 1 ? Math.sin(sP * Math.PI) * 0.9 : 0;
            const sEase = easeOutCubic(sP);
            sparkRefs.current.forEach((el, idx) => {
                if (!el) return;
                const sp = FLIGHT_SPARKS[idx];
                el.style.opacity = sAlpha.toFixed(3);
                el.style.transform = `translate3d(${(startCx + sp.dx * sEase).toFixed(2)}px, ${(startCy + sp.dy * sEase).toFixed(2)}px, 0) scale(${lerp(0.5, 1.15, Math.sin(sP * Math.PI)).toFixed(3)})`;
            });

            // 9. Arrival halo bloom at the exact sky slot
            if (haloRef.current) {
                const hP = clamp01((t - 0.8) / 0.2);
                haloRef.current.style.opacity = (
                    hP > 0 && hP < 1 ? Math.sin(hP * Math.PI) * 0.75 : 0
                ).toFixed(3);
                haloRef.current.style.transform = `translate3d(${endX.toFixed(2)}px, ${endY.toFixed(2)}px, 0) scale(${lerp(0.35, 1.65, easeOutCubic(hP)).toFixed(3)})`;
            }
        };

        // Paint initial frame synchronously (eliminates 1-frame flash at top-left)
        applyFrame(0);

        const tick = (now: number) => {
            const t = clamp01((now - startTime) / DURATION_MS);
            applyFrame(t);
            if (t < 1) {
                rafId = requestAnimationFrame(tick);
            } else if (!finished) {
                finished = true;
                onCompleteRef.current();
            }
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [ceremony, slotCoordsRef]);

    if (!ceremony) return null;

    const fromW = Math.max(240, ceremony.fromRect.width);
    const fromH = Math.max(260, ceremony.fromRect.height);
    const baseSize = ceremony.endSize * 2;

    return (
        <div
            className="fixed inset-0 z-[60] pointer-events-none overflow-hidden"
            aria-hidden="true"
        >
            {/* Seamlessly fading dim backdrop matching Modal 1 */}
            <div
                ref={backdropRef}
                className="fixed inset-0 bg-black will-change-transform"
            />

            {/* Expanding gold ring */}
            <div
                ref={ringRef}
                className="fixed left-0 top-0 -ml-16 -mt-16 w-32 h-32 rounded-full border will-change-transform"
                style={{ borderColor: theme.accent, opacity: 0 }}
            />

            {/* Stardust sparks */}
            {FLIGHT_SPARKS.map((sp, idx) => (
                <span
                    key={idx}
                    ref={(el) => {
                        sparkRefs.current[idx] = el;
                    }}
                    className="fixed left-0 top-0 rounded-full will-change-transform"
                    style={{
                        width: `${sp.size}px`,
                        height: `${sp.size}px`,
                        marginLeft: `-${sp.size / 2}px`,
                        marginTop: `-${sp.size / 2}px`,
                        backgroundColor: idx % 2 === 0 ? theme.accent : theme.ink,
                        opacity: 0,
                    }}
                />
            ))}

            {/* Zero-blur soft radial aura */}
            <div
                ref={auraRef}
                className="fixed left-0 top-0 -ml-20 -mt-20 w-40 h-40 rounded-full will-change-transform"
                style={{
                    background: `radial-gradient(circle, ${theme.glow}99 0%, ${theme.glow}2e 42%, transparent 72%)`,
                    opacity: 0,
                }}
            />

            {/* Folding Form Shell -> Exact Chosen Vessel Shape */}
            <div
                ref={shellRef}
                className="fixed left-0 top-0 overflow-hidden rounded-sm border will-change-transform"
                style={{
                    width: `${fromW}px`,
                    height: `${fromH}px`,
                    backgroundColor: '#0C0F16',
                    borderColor: theme.hairline,
                    transformOrigin: 'center center',
                }}
            >
                {/* Subtle ghost of the dark modal card dissolving cleanly during fold */}
                <div
                    ref={ghostRef}
                    className="w-full h-full flex flex-col p-5 sm:p-8 will-change-transform"
                    style={{ color: theme.ink }}
                >
                    <div
                        className="pb-4 border-b"
                        style={{ borderColor: theme.hairline }}
                    >
                        <p
                            className="text-[10px] uppercase tracking-[0.24em]"
                            style={{ color: theme.accent }}
                        >
                            For {ceremony.ownerName}’s Sky
                        </p>
                        <div className="font-editorial text-3xl font-light mt-1">
                            Release a Keepsake
                        </div>
                    </div>
                    <div
                        className="mt-5 rounded-sm border border-white/10 bg-[#121621] p-4 text-sm leading-relaxed text-[#F4EFE6]/70 overflow-hidden"
                        style={{
                            display: '-webkit-box',
                            WebkitLineClamp: 4,
                            WebkitBoxOrient: 'vertical',
                        }}
                    >
                        {ceremony.messagePreview}
                    </div>
                </div>

                {/* Gold origami fold gleam, glowing border & inner crease lines */}
                <div
                    ref={foldGlowRef}
                    className="absolute inset-0 pointer-events-none border"
                    style={{
                        opacity: 0,
                        borderColor: theme.accent,
                        background: `radial-gradient(circle at 50% 52%, ${theme.accent}70 0%, ${theme.glow}28 45%, transparent 75%)`,
                    }}
                >
                    {ceremony.vessel === 'crane' && (
                        <div
                            className="absolute inset-0"
                            style={{
                                background: `linear-gradient(135deg, transparent 49.5%, ${theme.accent}66 50%, transparent 50.5%), linear-gradient(45deg, transparent 49.5%, ${theme.accent}66 50%, transparent 50.5%)`,
                            }}
                        />
                    )}
                    {ceremony.vessel === 'lantern' && (
                        <div
                            className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[48%] border-x"
                            style={{ borderColor: `${theme.accent}55` }}
                        />
                    )}
                    {ceremony.vessel === 'capsule' && (
                        <div
                            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-8"
                            style={{ backgroundColor: `${theme.accentSoft}55` }}
                        />
                    )}
                </div>
            </div>

            {/* Crisp Vector Vessel Artwork riding the exact same flight curve */}
            <div
                ref={vesselRef}
                className="fixed left-0 top-0 will-change-transform"
                style={{
                    marginLeft: `-${baseSize / 2}px`,
                    marginTop: `-${(baseSize * 1.25) / 2}px`,
                    transformOrigin: 'center center',
                    opacity: 0,
                }}
            >
                <VesselArtwork
                    vessel={ceremony.vessel}
                    theme={theme}
                    isUnlocked={false}
                    isOpened={false}
                    size={baseSize}
                />
            </div>

            {/* Arrival halo at exact destination slot */}
            <div
                ref={haloRef}
                className="fixed left-0 top-0 -ml-8 -mt-8 w-16 h-16 rounded-full border will-change-transform"
                style={{ borderColor: theme.accent, opacity: 0 }}
            />
        </div>
    );
}

// ============================================================================
// MAIN APPLICATION: NOCTURNE '27
// ============================================================================

export default function App() {
    const initial = useMemo(() => loadState(), []);
    const [skies, setSkies] = useState<Record<string, LocalSky>>(initial.skies);
    const [openedIds, setOpenedIds] = useState<Record<string, boolean>>(
        initial.openedIds
    );

    // Firebase Auth & Cloud Firestore state
    const [authUser, setAuthUser] = useState<any>(null);
    const [myCloudSkies, setMyCloudSkies] = useState<SkyDoc[]>([]);
    const [cloudSky, setCloudSky] = useState<SkyDoc | null>(null);
    const [cloudVessels, setCloudVessels] = useState<VesselDoc[]>([]);
    const [cloudMessages, setCloudMessages] = useState<Record<string, MessageDoc>>(
        {}
    );
    const [cloudLoading, setCloudLoading] = useState(() => {
        try {
            const params = new URLSearchParams(window.location.search);
            const q = params.get('s') || params.get('sky');
            return isFirebaseConfigured && Boolean(q) && q !== 'kabir27';
        } catch {
            return false;
        }
    });
    const [cloudNotFound, setCloudNotFound] = useState(false);
    const [isSubmittingWish, setIsSubmittingWish] = useState(false);
    const [isCreatingSky, setIsCreatingSky] = useState(false);
    const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);

    const [activeSlug, setActiveSlug] = useState(() => {
        try {
            const params = new URLSearchParams(window.location.search);
            const q = params.get('s') || params.get('sky');
            if (q) return q;
        } catch {
            // ignore
        }
        return isFirebaseConfigured ? '' : 'kabir27';
    });

    // Whether we are actively viewing a live Firestore sky vs local demo sky
    const isCloudMode =
        isFirebaseConfigured && Boolean(activeSlug) && activeSlug !== 'kabir27';
    const isAwaitingCloudSky = isCloudMode && !cloudSky && !cloudNotFound;
    const demoSky = skies[activeSlug] || skies.kabir27;
    const activeSky: LocalSky =
        isCloudMode && cloudSky
            ? {
                ...cloudSky,
                keepsakes: cloudVessels.map((v) => ({
                    id: v.id,
                    vessel: v.vessel,
                    category: v.category,
                    senderName: v.senderName,
                    isAnonymous: v.isAnonymous,
                    message: cloudMessages[v.id]?.message || '',
                    hasPrivateMessage: Boolean(cloudMessages[v.id]?.message),
                    createdAt: v.createdAt,
                })),
            }
            : isAwaitingCloudSky
                ? {
                    slug: activeSlug,
                    ownerUid: '',
                    ownerName: '',
                    prompt: '',
                    theme: 'obsidian',
                    keepsakes: [],
                }
                : demoSky;

    const isOwner = isCloudMode
        ? Boolean(cloudSky && authUser && cloudSky.ownerUid === authUser.uid)
        : true;

    const theme = THEMES[activeSky.theme] || THEMES.obsidian;

    // Interactive states
    const [previewMidnight, setPreviewMidnight] = useState(false);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [shudderId, setShudderId] = useState<string | null>(null);
    const [ascendingId, setAscendingId] = useState<string | null>(null);
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 640 : false
    );

    // Refs for seamless fold-and-flight handoff & zero-jitter coordinate sync
    const composeCardRef = useRef<HTMLDivElement | null>(null);
    const preSubmitIdsRef = useRef<Set<string> | null>(null);
    const slotCoordsRef = useRef<
        Map<string, { x: number; y: number; scale: number }>
    >(new Map());
    const [releaseCeremony, setReleaseCeremony] =
        useState<ReleaseCeremonyPayload | null>(null);

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth < 640);
        window.addEventListener('resize', onResize, { passive: true });
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // Modals & Drawers
    const [isComposeOpen, setIsComposeOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isShareOpen, setIsShareOpen] = useState(false);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isPostReleasePromptOpen, setIsPostReleasePromptOpen] = useState(false);
    const [readingId, setReadingId] = useState<string | null>(null);

    // Composer Form State
    const [vessel, setVessel] = useState<VesselId>('lantern');
    const [category, setCategory] = useState<CategoryId>('2026 Memory');
    const [message, setMessage] = useState('');
    const [senderName, setSenderName] = useState('');
    const [isAnonymous, setIsAnonymous] = useState(false);

    // Create Sky Form State
    const [newOwner, setNewOwner] = useState('');
    const [newPrompt, setNewPrompt] = useState(
        'Leave a 2026 memory, a quiet confession, or a toast for 2027.'
    );
    const [newTheme, setNewTheme] = useState<ThemeId>('obsidian');

    // Toast & Copy
    const [toast, setToast] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    // Audio state (ambient unlocks automatically on first interaction)
    const [soundOn, setSoundOn] = useState(() => {
        try {
            const saved = localStorage.getItem('nocturne_27_sound');
            return saved === null ? true : saved === 'true';
        } catch {
            return true;
        }
    });

    useEffect(() => {
        sound.setEnabled(soundOn);
        try {
            localStorage.setItem('nocturne_27_sound', String(soundOn));
        } catch {
            // ignore
        }
    }, [soundOn]);

    useEffect(() => {
        const unlockOnce = () => {
            if (sound.isEnabled()) {
                sound.unlock();
            }
            window.removeEventListener('pointerdown', unlockOnce);
            window.removeEventListener('keydown', unlockOnce);
        };
        window.addEventListener('pointerdown', unlockOnce, { passive: true });
        window.addEventListener('keydown', unlockOnce, { passive: true });
        return () => {
            window.removeEventListener('pointerdown', unlockOnce);
            window.removeEventListener('keydown', unlockOnce);
        };
    }, []);

    // Live Countdown to Jan 1, 2027 00:00:00 IST
    const [countdown, setCountdown] = useState({
        days: 0,
        hours: 0,
        mins: 0,
        secs: 0,
        isPast: false,
    });

    useEffect(() => {
        saveState(skies, openedIds);
    }, [skies, openedIds]);

    // Initialize Firebase Anonymous Auth automatically (zero-friction 1-click ownership)
    useEffect(() => {
        if (!isFirebaseConfigured) return;
        const unsub = subscribeAuth((user) => {
            setAuthUser(user);
            if (!user) {
                ensureSignedIn().catch(() => {
                    // ignore offline init error
                });
            }
        });
        return () => unsub();
    }, []);

    // Load current user's skies (works seamlessly across devices when linked with Google)
    useEffect(() => {
        if (!isFirebaseConfigured || !authUser?.uid) {
            setMyCloudSkies([]);
            return;
        }
        let cancelled = false;
        fetchMySkies(authUser.uid)
            .then((list) => {
                if (cancelled) return;
                setMyCloudSkies(list);
                if (!activeSlug && list.length > 0) {
                    setActiveSlug(list[0].slug);
                    setSkyUrl(list[0].slug);
                }
            })
            .catch(() => {
                // ignore query error
            });
        return () => {
            cancelled = true;
        };
    }, [authUser?.uid]);

    // Subscribe to public sky doc + public vessels when viewing a Firestore sky
    useEffect(() => {
        if (!isCloudMode || !activeSlug) {
            setCloudSky(null);
            setCloudVessels([]);
            setCloudNotFound(false);
            return;
        }
        setCloudLoading(true);
        setCloudNotFound(false);

        const unsubSky = subscribeSky(
            activeSlug,
            (sky) => {
                setCloudSky(sky);
                setCloudLoading(false);
                setCloudNotFound(!sky);
            },
            () => {
                setCloudLoading(false);
            }
        );

        const unsubVessels = subscribeVessels(
            activeSlug,
            (vessels) => {
                setCloudVessels(vessels);
            },
            () => {
                // ignore
            }
        );

        return () => {
            unsubSky();
            unsubVessels();
        };
    }, [isCloudMode, activeSlug]);

    // STRICT PRIVACY: Subscribe to private messages ONLY when authenticated user IS the sky owner
    useEffect(() => {
        if (!isCloudMode || !activeSlug || !isOwner) {
            setCloudMessages({});
            return;
        }
        const unsub = subscribeOwnerMessages(
            activeSlug,
            (msgs) => {
                setCloudMessages(msgs);
            },
            () => {
                setCloudMessages({});
            }
        );
        return () => unsub();
    }, [isCloudMode, activeSlug, isOwner]);

    useEffect(() => {
        const update = () => {
            const diff = UNLOCK_TIMESTAMP - Date.now();
            if (diff <= 0) {
                setCountdown({ days: 0, hours: 0, mins: 0, secs: 0, isPast: true });
                return;
            }
            setCountdown({
                days: Math.floor(diff / (1000 * 60 * 60 * 24)),
                hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
                mins: Math.floor((diff / (1000 * 60)) % 60),
                secs: Math.floor((diff / 1000) % 60),
                isPast: false,
            });
        };
        update();
        const timer = setInterval(update, 1000);
        return () => clearInterval(timer);
    }, []);

    const showToast = useCallback((text: string) => {
        setToast(text);
    }, []);

    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 3200);
        return () => clearTimeout(t);
    }, [toast]);

    // Live cloud skies strictly unlock at real midnight; preview toggle only applies to demo sky
    const isUnlocked = isCloudMode
        ? countdown.isPast
        : previewMidnight || countdown.isPast;

    // Map keepsakes onto curated celestial arc slots (separate peripheral layout for mobile)
    const placedKeepsakes = useMemo(() => {
        const slots = isMobile ? MOBILE_CELESTIAL_SLOTS : CELESTIAL_SLOTS;
        return activeSky.keepsakes.map((item, idx) => {
            const slot = slots[idx % slots.length];
            const ringOffset = Math.floor(idx / slots.length) * (isMobile ? 3 : 4);
            return {
                ...item,
                x: Math.min(
                    92,
                    Math.max(8, slot.x + (idx % 2 === 0 ? ringOffset : -ringOffset))
                ),
                y: Math.min(
                    isMobile ? 80 : 68,
                    Math.max(isMobile ? 17 : 11, slot.y + ringOffset * 0.4)
                ),
                scale: slot.scale,
                duration: 5.2 + (idx % 5) * 0.85,
                delay: (idx * 0.37) % 2.4,
            };
        });
    }, [activeSky.keepsakes, isMobile]);

    // Keep live landing coordinates synced without re-rendering VesselFoldFlight
    useEffect(() => {
        const map = new Map<string, { x: number; y: number; scale: number }>();
        placedKeepsakes.forEach((k) => {
            map.set(k.id, { x: k.x, y: k.y, scale: k.scale });
        });
        slotCoordsRef.current = map;
    }, [placedKeepsakes]);

    const getNextSlotCoords = useCallback(
        (index: number) => {
            const slots = isMobile ? MOBILE_CELESTIAL_SLOTS : CELESTIAL_SLOTS;
            const slot = slots[index % slots.length];
            const ringOffset = Math.floor(index / slots.length) * (isMobile ? 3 : 4);
            return {
                x: Math.min(
                    92,
                    Math.max(8, slot.x + (index % 2 === 0 ? ringOffset : -ringOffset))
                ),
                y: Math.min(
                    isMobile ? 80 : 68,
                    Math.max(isMobile ? 17 : 11, slot.y + ringOffset * 0.4)
                ),
            };
        },
        [isMobile]
    );

    // Subtle constellation edges connecting neighboring keepsakes
    const constellationLines = useMemo(() => {
        const lines: { id: string; x1: number; y1: number; x2: number; y2: number }[] =
            [];
        for (let i = 0; i < placedKeepsakes.length - 1; i++) {
            const a = placedKeepsakes[i];
            const b = placedKeepsakes[i + 1];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (dist < 38) {
                lines.push({
                    id: `${a.id}-${b.id}`,
                    x1: a.x,
                    y1: a.y,
                    x2: b.x,
                    y2: b.y,
                });
            }
        }
        return lines;
    }, [placedKeepsakes]);

    // Memoized starfield
    const stars = useMemo(
        () =>
            Array.from({ length: 68 }, (_, i) => ({
                x: ((i * 67 + 13) % 98) + 1,
                y: ((i * 43 + 7) % 72) + 2,
                r: i % 7 === 0 ? 1.4 : 0.8,
                delay: `${(i * 0.33) % 4.2}s`,
            })),
        []
    );

    const readingIndex = useMemo(
        () => activeSky.keepsakes.findIndex((k) => k.id === readingId),
        [activeSky.keepsakes, readingId]
    );
    const readingItem =
        readingIndex >= 0 ? activeSky.keepsakes[readingIndex] : null;

    const stepLetter = useCallback(
        (dir: number) => {
            if (readingIndex < 0 || activeSky.keepsakes.length === 0) return;
            const nextIdx =
                (readingIndex + dir + activeSky.keepsakes.length) %
                activeSky.keepsakes.length;
            const next = activeSky.keepsakes[nextIdx];
            sound.playLetterOpen();
            setReadingId(next.id);
            setOpenedIds((prev) => ({ ...prev, [next.id]: true }));
        },
        [readingIndex, activeSky.keepsakes]
    );

    // Keyboard navigation for Letter Reveal Modal
    useEffect(() => {
        if (!readingId) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setReadingId(null);
            if (e.key === 'ArrowRight') stepLetter(1);
            if (e.key === 'ArrowLeft') stepLetter(-1);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [readingId, stepLetter]);

    const handleKeepsakeClick = (item: LocalKeepsake) => {
        // STRICT PRIVACY: Friends cannot open/read message bodies even after midnight
        if (isCloudMode && !isOwner) {
            sound.playSealedTap();
            setShudderId(item.id);
            setTimeout(
                () => setShudderId((cur) => (cur === item.id ? null : cur)),
                550
            );
            showToast(
                `Private keepsake · Only ${activeSky.ownerName} can read this message`
            );
            return;
        }

        if (!isUnlocked) {
            sound.playSealedTap();
            setShudderId(item.id);
            setTimeout(
                () => setShudderId((cur) => (cur === item.id ? null : cur)),
                550
            );
            const hh = String(countdown.hours).padStart(2, '0');
            const mm = String(countdown.mins).padStart(2, '0');
            const ss = String(countdown.secs).padStart(2, '0');
            showToast(
                `Sealed until midnight · Opens in ${countdown.days}d ${hh}:${mm}:${ss}`
            );
            return;
        }
        sound.playLetterOpen();
        setReadingId(item.id);
        setOpenedIds((prev) => ({ ...prev, [item.id]: true }));
    };

    const handleThemeSwitch = (themeId: ThemeId) => {
        sound.playSoftClick();
        if (isCloudMode && isOwner && cloudSky) {
            setCloudSky({ ...cloudSky, theme: themeId });
            updateSkyThemeInDb(cloudSky.slug, themeId).catch(() => {
                showToast('Could not save theme');
            });
            return;
        }
        setSkies((prev) => ({
            ...prev,
            [activeSky.slug]: { ...activeSky, theme: themeId },
        }));
    };

    const handleCeremonyComplete = useCallback(() => {
        setReleaseCeremony(null);
        setAscendingId(null);
        // Invite visitors (or demo testers) to create their own private sky after landing
        if (!isCloudMode || !isOwner) {
            window.setTimeout(() => {
                setIsPostReleasePromptOpen(true);
            }, 450);
        }
    }, [isCloudMode, isOwner]);

    const handleComposeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmittingWish || releaseCeremony) return;

        const cleanMessage = sanitizePlainText(message, 320, true);
        if (!cleanMessage) {
            showToast('Please write plain text (HTML tags are not allowed)');
            return;
        }

        const chosenVessel: VesselId = vessel;
        const cleanSender = isAnonymous
            ? 'Anonymous'
            : sanitizePlainText(senderName, 24, false) || 'A Friend';

        // Capture destination slot BEFORE async write so racing snapshots can't shift it
        const slotIdx = activeSky.keepsakes.length;
        const slots = isMobile ? MOBILE_CELESTIAL_SLOTS : CELESTIAL_SLOTS;
        const targetSlot = slots[slotIdx % slots.length];
        const target = getNextSlotCoords(slotIdx);
        const endSize = isMobile ? 32 : 44;

        const captureRect = () => {
            const rect = composeCardRef.current?.getBoundingClientRect();
            if (rect && rect.width > 0 && rect.height > 0) {
                return {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                };
            }
            const w = Math.min(512, window.innerWidth - 28);
            const h = Math.min(560, window.innerHeight * 0.85);
            return {
                left: (window.innerWidth - w) / 2,
                top: (window.innerHeight - h) / 2,
                width: w,
                height: h,
            };
        };

        const launchFoldFlight = (id: string) => {
            const fromRect = captureRect();
            preSubmitIdsRef.current = null;
            sound.playWishRelease();
            setAscendingId(id);
            // Single React batch: unmount modal immediately & mount folding shell at exact fromRect
            setReleaseCeremony({
                id,
                vessel: chosenVessel,
                ownerName: activeSky.ownerName,
                messagePreview: cleanMessage.slice(0, 140),
                fromRect,
                targetX: target.x,
                targetY: target.y,
                targetScale: targetSlot.scale,
                endSize,
            });
            setIsComposeOpen(false);
            setMessage('');
            setSenderName('');
            setIsAnonymous(false);
        };

        if (isCloudMode && cloudSky) {
            setIsSubmittingWish(true);
            // Hide optimistic Firestore snapshot arrival until the vessel finishes landing
            preSubmitIdsRef.current = new Set(activeSky.keepsakes.map((k) => k.id));
            try {
                const newId = await submitWishInDb(cloudSky.slug, {
                    vessel: chosenVessel,
                    category,
                    senderName: cleanSender,
                    isAnonymous,
                    message: cleanMessage,
                });
                launchFoldFlight(newId);
                showToast('Your sealed wish has risen into the sky');
            } catch {
                preSubmitIdsRef.current = null;
                showToast('Could not send wish — please check connection');
            } finally {
                setIsSubmittingWish(false);
            }
            return;
        }

        const id = `k-${Date.now()}`;
        const newKeepsake: LocalKeepsake = {
            id,
            vessel: chosenVessel,
            category,
            senderName: cleanSender,
            isAnonymous,
            message: cleanMessage,
            createdAt: new Date().toISOString(),
        };

        setSkies((prev) => ({
            ...prev,
            [activeSky.slug]: {
                ...activeSky,
                keepsakes: [...activeSky.keepsakes, newKeepsake],
            },
        }));

        launchFoldFlight(id);
        showToast('Your keepsake has risen into the midnight sky');
    };

    const handleCreateSky = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = sanitizePlainText(newOwner, 22, false);
        if (!trimmed || isCreatingSky) return;
        const cleanPrompt =
            sanitizePlainText(newPrompt, 95, false) ||
            'Leave a 2026 memory, a quiet confession, or a toast for 2027.';
        const slug = createSlug();

        if (isFirebaseConfigured) {
            setIsCreatingSky(true);
            try {
                const created = await createSkyInDb({
                    slug,
                    ownerName: trimmed,
                    prompt: cleanPrompt,
                    theme: newTheme,
                });
                setMyCloudSkies((prev) => [
                    created,
                    ...prev.filter((s) => s.slug !== created.slug),
                ]);
                setCloudSky(created);
                setActiveSlug(created.slug);
                setPreviewMidnight(false);
                setIsCreateOpen(false);
                setNewOwner('');
                sound.playMidnightReveal();
                setSkyUrl(created.slug);
                showToast(`${trimmed}’s private sky is live — share your link!`);
            } catch {
                showToast('Could not create sky — check Firebase setup');
            } finally {
                setIsCreatingSky(false);
            }
            return;
        }

        const created: LocalSky = {
            slug,
            ownerName: trimmed,
            prompt: cleanPrompt,
            theme: newTheme,
            createdAt: new Date().toISOString(),
            keepsakes: [
                {
                    id: `welcome-${Date.now()}`,
                    vessel: 'lantern',
                    category: 'Midnight Toast',
                    senderName: 'nocturne ’27',
                    isAnonymous: false,
                    message: `Welcome to ${trimmed}’s Midnight Sky. Share your link so friends can release sealed lanterns, orbs, and letters before the clock strikes twelve.`,
                    createdAt: new Date().toISOString(),
                },
            ],
        };

        setSkies((prev) => ({ ...prev, [slug]: created }));
        setActiveSlug(slug);
        setPreviewMidnight(false);
        setIsCreateOpen(false);
        setNewOwner('');
        sound.playMidnightReveal();
        setSkyUrl(slug);
        showToast(`${trimmed}’s Midnight Sky is ready`);
    };

    const handleGoogleConnect = async () => {
        if (!isFirebaseConfigured || isConnectingGoogle) return;
        setIsConnectingGoogle(true);
        try {
            const { user, linked } = await connectGoogleAccount();
            setAuthUser(user);
            sound.playMidnightReveal();
            showToast(
                linked
                    ? 'Sky saved to your Google account!'
                    : `Signed in as ${user?.displayName || user?.email || 'Google user'}`
            );
        } catch {
            showToast('Google sign-in cancelled');
        } finally {
            setIsConnectingGoogle(false);
        }
    };

    const handleSignOut = async () => {
        try {
            await signOutAccount();
            setMyCloudSkies([]);
            sound.playSoftClick();
            showToast('Signed out');
        } catch {
            // ignore
        }
    };

    const shareUrl = useMemo(() => {
        try {
            return `${window.location.origin}${window.location.pathname}?s=${activeSky.slug}`;
        } catch {
            return `https://nocturne27.app/?s=${activeSky.slug}`;
        }
    }, [activeSky.slug]);

    const handleCopyShare = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
        } catch {
            // ignore
        }
        setCopied(true);
        sound.playSoftClick();
        showToast('Observatory link copied');
        setTimeout(() => setCopied(false), 2200);
    };

    return (
        <div
            className="relative w-full min-h-[100dvh] h-[100dvh] overflow-hidden select-none transition-colors duration-1000"
            style={{
                background: `linear-gradient(180deg, ${theme.skyTop} 0%, ${theme.skyMid} 56%, ${theme.skyHorizon} 78%, ${theme.waterTop} 78.2%, ${theme.waterBottom} 100%)`,
                color: theme.ink,
                fontFamily:
                    "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
            }}
        >
            {/* Google Fonts & Editorial Keyframes */}
            <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500&family=JetBrains+Mono:wght@300;400&family=Plus+Jakarta+Sans:wght@300;400;500;600&display=swap');

        .font-editorial { font-family: 'Cormorant Garamond', Georgia, serif; }
        .font-mono-tech { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
        .font-script { font-family: 'Caveat', cursive; }

        .nc-note-input:focus {
          border-color: var(--nc-accent);
          box-shadow: 0 0 0 2px rgba(223, 194, 140, 0.14);
        }

        @keyframes ncSpinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .nc-spin-slow {
          animation: ncSpinSlow 140s linear infinite;
          transform-origin: 280px 280px;
        }
        .nc-spin-center {
          animation: ncSpinSlow 90s linear infinite;
          transform-origin: center center;
        }
        @keyframes ncSpinReverse {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        .nc-spin-reverse {
          animation: ncSpinReverse 190s linear infinite;
          transform-origin: 280px 280px;
        }

        @keyframes ncTwinkle {
          0%, 100% { opacity: 0.2; }
          50% { opacity: 0.85; }
        }
        .nc-twinkle { animation: ncTwinkle 4.2s ease-in-out infinite; }

        @keyframes ncFlicker {
          0%, 100% { opacity: 0.52; }
          50% { opacity: 0.82; }
        }
        .nc-flicker { animation: ncFlicker 2.8s ease-in-out infinite; }

        @keyframes ncEmber {
          0% { transform: translateY(0px); opacity: 0.7; }
          100% { transform: translateY(10px); opacity: 0; }
        }
        .nc-ember { animation: ncEmber 2.6s ease-out infinite; }

        @keyframes ncPulse {
          0%, 100% { opacity: 0.35; transform: scale(0.9); }
          50% { opacity: 1; transform: scale(1.25); }
        }
        .nc-pulse {
          animation: ncPulse 2s ease-in-out infinite;
          transform-box: fill-box;
          transform-origin: center;
        }

        @keyframes ncShimmerWater {
          0%, 100% { opacity: 0.14; transform: scaleX(0.92); }
          50% { opacity: 0.28; transform: scaleX(1.08); }
        }
        .nc-shimmer { animation: ncShimmerWater 4.4s ease-in-out infinite; }

        @keyframes ncShootingStar {
          0% {
            transform: translate3d(0, 0, 0) rotate(26deg);
            opacity: 0;
          }
          1.5% {
            opacity: 1;
          }
          7% {
            transform: translate3d(420px, 205px, 0) rotate(26deg);
            opacity: 0;
          }
          100% {
            transform: translate3d(420px, 205px, 0) rotate(26deg);
            opacity: 0;
          }
        }
        .nc-shooting-star {
          opacity: 0;
          animation: ncShootingStar 11s cubic-bezier(0.15, 0.7, 0.3, 1) infinite both;
          transform-origin: right center;
          will-change: transform, opacity;
        }

        @keyframes ncWaveDrift {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .nc-wave-slow {
          animation: ncWaveDrift 26s linear infinite;
          will-change: transform;
        }
        .nc-wave-mid {
          animation: ncWaveDrift 18s linear infinite reverse;
          will-change: transform;
        }

        @keyframes ncRippleFloat {
          0%, 100% { transform: translateX(-14px) scaleX(0.88); opacity: 0.09; }
          50% { transform: translateX(14px) scaleX(1.08); opacity: 0.26; }
        }
        .nc-ripple {
          animation: ncRippleFloat 6.5s ease-in-out infinite;
          will-change: transform, opacity;
        }
      `}</style>

            {/* Subtle SVG Film-Grain Texture Overlay */}
            <svg
                className="fixed inset-0 w-full h-full pointer-events-none z-50 opacity-[0.035]"
                aria-hidden="true"
            >
                <filter id="nocturneGrain">
                    <feTurbulence
                        type="fractalNoise"
                        baseFrequency="0.85"
                        numOctaves="3"
                        stitchTiles="stitch"
                    />
                </filter>
                <rect width="100%" height="100%" filter="url(#nocturneGrain)" />
            </svg>

            {/* ==================================================================== */}
            {/* ATMOSPHERIC NIGHT SKY, HORIZON & STILL WATER                         */}
            {/* ==================================================================== */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {/* Subtle Starfield */}
                <svg className="w-full h-full" preserveAspectRatio="none">
                    {stars.map((s, idx) => (
                        <circle
                            key={idx}
                            cx={`${s.x}%`}
                            cy={`${s.y}%`}
                            r={s.r}
                            fill={theme.ink}
                            className="nc-twinkle"
                            style={{ animationDelay: s.delay }}
                        />
                    ))}
                </svg>

                {/* Occasional Delicate Shooting Stars */}
                <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
                    {[
                        {
                            top: '11%',
                            left: '12%',
                            width: '130px',
                            duration: '11s',
                            delay: '1.2s',
                        },
                        {
                            top: '7%',
                            left: '52%',
                            width: '110px',
                            duration: '15s',
                            delay: '6.4s',
                        },
                        {
                            top: '20%',
                            left: '28%',
                            width: '95px',
                            duration: '19s',
                            delay: '12.5s',
                        },
                    ].map((st, idx) => (
                        <div
                            key={`shooting-${idx}`}
                            className="absolute nc-shooting-star h-[1.5px] rounded-full"
                            style={{
                                top: st.top,
                                left: st.left,
                                width: st.width,
                                animationDuration: st.duration,
                                animationDelay: st.delay,
                                background: `linear-gradient(90deg, transparent 0%, ${theme.accent}44 45%, ${theme.ink} 100%)`,
                                boxShadow: `0 0 6px ${theme.glow}66`,
                            }}
                        >
                            <span
                                className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full"
                                style={{
                                    backgroundColor: theme.ink,
                                    boxShadow: `0 0 8px 2px ${theme.accent}`,
                                }}
                            />
                        </div>
                    ))}
                </div>

                {/* Soft Horizon Lunar Glow */}
                <div
                    className="absolute left-1/2 -translate-x-1/2 bottom-[19%] w-[75vw] h-[26vh] rounded-full blur-[90px] transition-colors duration-1000"
                    style={{
                        background: `radial-gradient(ellipse at center, ${theme.glow} 0%, transparent 72%)`,
                        opacity: isUnlocked ? 0.22 : 0.11,
                    }}
                />

                {/* Distant Layered Mountain Silhouette at 78% Horizon */}
                <svg
                    viewBox="0 0 1440 160"
                    preserveAspectRatio="none"
                    className="absolute left-0 right-0 bottom-[21.8%] w-full h-[9vh] sm:h-[11vh]"
                    aria-hidden="true"
                >
                    <path
                        d="M0 160 L0 112 Q160 66 320 98 T680 86 T1060 104 T1440 78 L1440 160 Z"
                        fill={theme.waterTop}
                        opacity="0.72"
                    />
                    <path
                        d="M0 160 L0 130 Q240 94 520 124 T980 112 T1440 126 L1440 160 Z"
                        fill={theme.waterTop}
                    />
                </svg>

                {/* Still Water Horizon Hairline */}
                <div
                    className="absolute left-0 right-0 bottom-[21.8%] h-px"
                    style={{
                        background: `linear-gradient(90deg, transparent 0%, ${theme.hairline} 25%, ${theme.accent} 50%, ${theme.hairline} 75%, transparent 100%)`,
                        opacity: 0.45,
                    }}
                />

                {/* Shimmering Water Reflections & Gentle Waves */}
                <div className="absolute left-0 right-0 bottom-0 h-[21.8%] overflow-hidden">
                    {/* Keepsake reflections */}
                    {placedKeepsakes.map((k) => (
                        <div
                            key={`ref-${k.id}`}
                            className="absolute top-0 -translate-x-1/2 nc-shimmer"
                            style={{
                                left: `${k.x}%`,
                                width: '28px',
                                height: '88%',
                                background: `linear-gradient(180deg, ${theme.glow} 0%, transparent 100%)`,
                                filter: 'blur(9px)',
                                animationDelay: `${k.delay}s`,
                            }}
                        />
                    ))}

                    {/* Slow layered midnight water waves */}
                    <svg
                        viewBox="0 0 2880 120"
                        preserveAspectRatio="none"
                        className="absolute top-0 left-0 w-[200%] h-[58%] nc-wave-slow opacity-45"
                        aria-hidden="true"
                    >
                        <path
                            d="M0 32 Q180 10 360 32 T720 32 T1080 32 T1440 32 T1800 32 T2160 32 T2520 32 T2880 32 L2880 120 L0 120 Z"
                            fill={theme.waterTop}
                            fillOpacity="0.5"
                        />
                        <path
                            d="M0 32 Q180 10 360 32 T720 32 T1080 32 T1440 32 T1800 32 T2160 32 T2520 32 T2880 32"
                            fill="none"
                            stroke={theme.accent}
                            strokeWidth="0.9"
                            opacity="0.28"
                        />
                    </svg>

                    <svg
                        viewBox="0 0 2880 120"
                        preserveAspectRatio="none"
                        className="absolute bottom-0 left-0 w-[200%] h-[52%] nc-wave-mid opacity-55"
                        aria-hidden="true"
                    >
                        <path
                            d="M0 44 Q240 24 480 44 T960 44 T1440 44 T1920 44 T2400 44 T2880 44 L2880 120 L0 120 Z"
                            fill={theme.waterBottom}
                            fillOpacity="0.6"
                        />
                        <path
                            d="M0 44 Q240 24 480 44 T960 44 T1440 44 T1920 44 T2400 44 T2880 44"
                            fill="none"
                            stroke={theme.glow}
                            strokeWidth="0.8"
                            opacity="0.22"
                        />
                    </svg>

                    {/* Delicate drifting horizontal water ripple glints */}
                    {[
                        { top: '18%', left: '14%', width: '90px', delay: '0s', duration: '6.2s' },
                        { top: '34%', left: '44%', width: '130px', delay: '1.8s', duration: '7.4s' },
                        { top: '26%', left: '72%', width: '85px', delay: '3.1s', duration: '6.8s' },
                        { top: '54%', left: '26%', width: '110px', delay: '2.4s', duration: '7.8s' },
                        { top: '62%', left: '62%', width: '120px', delay: '0.9s', duration: '6.6s' },
                        { top: '76%', left: '38%', width: '95px', delay: '4.1s', duration: '8.2s' },
                    ].map((rp, idx) => (
                        <div
                            key={`ripple-${idx}`}
                            className="absolute h-px rounded-full nc-ripple"
                            style={{
                                top: rp.top,
                                left: rp.left,
                                width: rp.width,
                                animationDelay: rp.delay,
                                animationDuration: rp.duration,
                                background: `linear-gradient(90deg, transparent 0%, ${theme.accent} 50%, transparent 100%)`,
                            }}
                        />
                    ))}
                </div>
            </div>

            {/* Midnight Willow Fireworks Layer */}
            <WillowFireworksCanvas active={isUnlocked} palette={theme.fireworkPalette} />

            {/* ==================================================================== */}
            {/* ULTRA-MINIMAL TOP BRAND MARK (LEAVES TOP-RIGHT OPEN FOR ADS)         */}
            {/* ==================================================================== */}
            <header className="relative z-30 w-full max-w-6xl mx-auto px-5 sm:px-9 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-7 flex items-center justify-start pointer-events-none">
                <button
                    onClick={() => {
                        setActiveSlug('kabir27');
                        setPreviewMidnight(false);
                    }}
                    className="pointer-events-auto font-editorial italic text-[23px] sm:text-[26px] tracking-wide hover:opacity-80 transition-opacity focus:outline-none whitespace-nowrap"
                    style={{ color: theme.ink }}
                >
                    nocturne ’27
                </button>
            </header>

            {/* ==================================================================== */}
            {/* CELESTIAL CONSTELLATION & FLOATING KEEPSAKES LAYER                   */}
            {/* ==================================================================== */}
            <div className="absolute inset-0 z-20 pointer-events-none">
                {/* Hairline Constellation Threads */}
                <svg className="w-full h-full" preserveAspectRatio="none" aria-hidden="true">
                    {constellationLines.map((line) => (
                        <line
                            key={line.id}
                            x1={`${line.x1}%`}
                            y1={`${line.y1}%`}
                            x2={`${line.x2}%`}
                            y2={`${line.y2}%`}
                            stroke={theme.accent}
                            strokeWidth="0.6"
                            opacity={isUnlocked ? '0.16' : '0.1'}
                        />
                    ))}
                </svg>

                {/* Floating Interactive Keepsake Vessels */}
                {placedKeepsakes.map((item) => {
                    const isHovered = hoveredId === item.id;
                    const isShuddering = shudderId === item.id;
                    const isOpened = !!openedIds[item.id];
                    const isPendingOptimistic = Boolean(
                        preSubmitIdsRef.current && !preSubmitIdsRef.current.has(item.id)
                    );
                    const isFlying =
                        (ascendingId === item.id && releaseCeremony?.id === item.id) ||
                        isPendingOptimistic;

                    return (
                        <motion.div
                            key={item.id}
                            initial={false}
                            animate={{
                                scale: isHovered ? item.scale * 1.15 : item.scale,
                                x: isShuddering ? [0, -5, 5, -3, 3, 0] : 0,
                            }}
                            transition={{
                                scale: { duration: 0.25 },
                                x: { duration: 0.45 },
                            }}
                            style={{
                                left: `${item.x}%`,
                                top: `${item.y}%`,
                                opacity: isFlying ? 0 : 1,
                            }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-pointer will-change-transform"
                            onMouseEnter={() => setHoveredId(item.id)}
                            onMouseLeave={() => setHoveredId(null)}
                            onClick={() => handleKeepsakeClick(item)}
                        >
                            {/* Gentle organic floating bob */}
                            <motion.div
                                animate={{ y: [-5, 5, -5], rotate: [-1.5, 1.5, -1.5] }}
                                transition={{
                                    duration: item.duration,
                                    repeat: Infinity,
                                    ease: 'easeInOut',
                                    delay: item.delay,
                                }}
                                className="relative flex flex-col items-center"
                            >
                                <VesselArtwork
                                    vessel={item.vessel}
                                    theme={theme}
                                    isUnlocked={isUnlocked}
                                    isOpened={isOpened}
                                    size={isMobile ? 32 : 44}
                                />

                                {/* Understated Editorial Hover Caption */}
                                <AnimatePresence>
                                    {isHovered && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 6 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 4 }}
                                            transition={{ duration: 0.18 }}
                                            className="absolute -top-11 whitespace-nowrap px-3 py-1.5 rounded-sm border text-[11px] tracking-wide pointer-events-none"
                                            style={{
                                                backgroundColor: 'rgba(7, 9, 14, 0.92)',
                                                borderColor: theme.hairline,
                                                color: theme.ink,
                                            }}
                                        >
                                            {isCloudMode && !isOwner ? (
                                                <>
                                                    <span className="opacity-80">Sealed Keepsake</span>
                                                    <span className="mx-1.5 opacity-35">·</span>
                                                    <span style={{ color: theme.accent }}>Private</span>
                                                </>
                                            ) : (
                                                <>
                                                    <span className="font-medium">
                                                        {item.isAnonymous ? 'Anonymous' : item.senderName}
                                                    </span>
                                                    <span className="mx-1.5 opacity-35">·</span>
                                                    <span className="opacity-65">{item.category}</span>
                                                    <span className="mx-1.5 opacity-35">·</span>
                                                    <span style={{ color: theme.accent }}>
                                                        {isUnlocked
                                                            ? isOpened
                                                                ? 'Read'
                                                                : 'Open'
                                                            : 'Sealed'}
                                                    </span>
                                                </>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.div>
                        </motion.div>
                    );
                })}
            </div>

            {/* ==================================================================== */}
            {/* CENTRAL ASTRONOMICAL DIAL & EDITORIAL HERO                           */}
            {/* ==================================================================== */}
            <main className="relative z-20 h-[calc(100dvh-76px)] sm:h-[calc(100dvh-88px)] flex flex-col items-center justify-center px-5 pb-28 sm:pb-20 pointer-events-none">
                <AstronomicalDial theme={theme} isUnlocked={isUnlocked} />

                <div className="relative z-10 text-center max-w-md mx-auto pointer-events-auto">
                    {/* Eyebrow */}
                    <p
                        className="text-[10px] sm:text-[11px] uppercase tracking-[0.28em] mb-3"
                        style={{ color: theme.accent }}
                    >
                        {cloudLoading
                            ? 'LOADING OBSERVATORY…'
                            : cloudNotFound
                                ? 'SKY NOT FOUND · SHOWING DEMO'
                                : isCloudMode && !isOwner
                                    ? 'SHARED SKY · WISHES ARE PRIVATE'
                                    : isUnlocked
                                        ? 'HAPPY NEW YEAR · XXVII'
                                        : 'MIDNIGHT OBSERVATORY · XXVI → XXVII'}
                    </p>

                    {/* Editorial Title */}
                    {isAwaitingCloudSky ? (
                        <div className="py-6 flex flex-col items-center">
                            <h1
                                className="font-editorial italic font-light text-3xl sm:text-4xl tracking-tight animate-pulse"
                                style={{ color: theme.muted }}
                            >
                                Opening observatory…
                            </h1>
                        </div>
                    ) : (
                        <>
                            <h1
                                className="font-editorial font-light text-[34px] sm:text-5xl md:text-[58px] leading-[1.06] tracking-tight"
                                style={{ color: theme.ink }}
                            >
                                {activeSky.ownerName}’s{' '}
                                <span className="italic whitespace-nowrap">Midnight Sky</span>
                            </h1>

                            {/* Prompt */}
                            <p
                                className="mt-3 text-xs sm:text-sm font-light leading-relaxed max-w-sm mx-auto"
                                style={{ color: theme.muted, textWrap: 'balance' }}
                            >
                                {activeSky.prompt}
                            </p>

                            {/* Precision Tabular Countdown */}
                            <div className="mt-7 mb-7">
                                {isUnlocked ? (
                                    <p
                                        className="font-editorial italic text-lg sm:text-xl"
                                        style={{ color: theme.accent }}
                                    >
                                        {activeSky.keepsakes.length === 1
                                            ? '1 keepsake is now unsealed — select the light to read.'
                                            : `All ${activeSky.keepsakes.length} keepsakes are now unsealed — select any light to read.`}
                                    </p>
                                ) : (
                                    <div className="inline-flex flex-col items-center">
                                        <div
                                            className="font-mono-tech flex items-start justify-center gap-1 sm:gap-2"
                                            style={{ color: theme.ink }}
                                        >
                                            {[
                                                { value: String(countdown.days).padStart(2, '0'), label: 'DAYS' },
                                                { value: String(countdown.hours).padStart(2, '0'), label: 'HRS' },
                                                { value: String(countdown.mins).padStart(2, '0'), label: 'MIN' },
                                                { value: String(countdown.secs).padStart(2, '0'), label: 'SEC' },
                                            ].map((unit, idx) => (
                                                <React.Fragment key={unit.label}>
                                                    <div className="flex flex-col items-center min-w-[2.4rem] sm:min-w-[3.1rem]">
                                                        <span className="text-lg sm:text-2xl tracking-[0.16em] font-light leading-none">
                                                            {unit.value}
                                                        </span>
                                                        <span className="mt-1.5 text-[9px] uppercase tracking-[0.22em] opacity-40 font-sans">
                                                            {unit.label}
                                                        </span>
                                                    </div>
                                                    {idx < 3 && (
                                                        <span className="text-lg sm:text-2xl font-light leading-none opacity-30">
                                                            :
                                                        </span>
                                                    )}
                                                </React.Fragment>
                                            ))}
                                        </div>
                                        <div
                                            className="mt-2.5 text-[10px] uppercase tracking-[0.24em]"
                                            style={{ color: theme.muted }}
                                        >
                                            {activeSky.keepsakes.length}{' '}
                                            {activeSky.keepsakes.length === 1
                                                ? 'keepsake'
                                                : 'keepsakes'}{' '}
                                            adrift · Unlocks Jan 1 IST
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Primary Refined CTA */}
                            <button
                                onClick={() => setIsComposeOpen(true)}
                                className="group inline-flex items-center gap-2.5 px-7 py-3 rounded-full text-xs uppercase tracking-[0.2em] font-medium transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
                                style={{
                                    backgroundColor: theme.accent,
                                    color: '#0B0B0D',
                                    boxShadow: `0 10px 36px -8px ${theme.glow}66`,
                                }}
                            >
                                <Plus className="w-3.5 h-3.5 stroke-[2]" />
                                <span>Release a Wish</span>
                            </button>
                        </>
                    )}
                </div>
            </main>

            {/* ==================================================================== */}
            {/* SYMMETRICAL BOTTOM OBSERVATORY DOCK (CLEAR OF TOP-RIGHT ADS)         */}
            {/* ==================================================================== */}
            <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 sm:left-8 sm:right-8 z-30 flex flex-col sm:flex-row items-center justify-between gap-2.5 pointer-events-none">
                {/* Centered Glass Dock on mobile (row 1) / middle slot on desktop */}
                <nav
                    aria-label="Observatory controls"
                    className="pointer-events-auto order-1 sm:order-2 flex items-center gap-2.5 sm:gap-3.5 px-3.5 sm:px-4 py-1.5 rounded-full border backdrop-blur-md shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
                    style={{
                        backgroundColor: 'rgba(7, 10, 16, 0.8)',
                        borderColor: theme.hairline,
                    }}
                >
                    {/* Theme Switcher Dots */}
                    <div className="flex items-center gap-2" role="group" aria-label="Sky theme">
                        {Object.values(THEMES).map((t) => {
                            const active = activeSky.theme === t.id;
                            return (
                                <button
                                    key={`dock-${t.id}`}
                                    onClick={() => handleThemeSwitch(t.id)}
                                    title={t.name}
                                    className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${active
                                            ? 'scale-125 ring-1 ring-offset-2 ring-offset-[#080A0F]'
                                            : 'opacity-45 hover:opacity-90'
                                        }`}
                                    style={
                                        {
                                            backgroundColor: t.dot,
                                            '--tw-ring-color': t.dot,
                                        } as React.CSSProperties
                                    }
                                />
                            );
                        })}
                    </div>

                    <span className="h-3.5 w-px bg-white/15" />

                    <button
                        onClick={() => setSoundOn((prev) => !prev)}
                        title={soundOn ? 'Mute soundscape' : 'Enable ambient sound'}
                        aria-label={soundOn ? 'Mute soundscape' : 'Enable ambient sound'}
                        className="p-1 opacity-75 hover:opacity-100 transition-opacity focus:outline-none"
                        style={{ color: soundOn ? theme.accent : theme.ink }}
                    >
                        {soundOn ? (
                            <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                            <VolumeX className="w-3.5 h-3.5" />
                        )}
                    </button>

                    <span className="h-3.5 w-px bg-white/15" />

                    <button
                        onClick={() => setIsShareOpen(true)}
                        className="text-[10px] sm:text-[11px] uppercase tracking-[0.15em] opacity-80 hover:opacity-100 transition-opacity whitespace-nowrap"
                    >
                        Share
                    </button>

                    <button
                        onClick={() => {
                            sound.playSoftClick();
                            if (authUser?.displayName && !newOwner) {
                                setNewOwner(authUser.displayName.split(' ')[0]);
                            }
                            setIsCreateOpen(true);
                        }}
                        className="px-3 py-1 rounded-full text-[10px] sm:text-[11px] uppercase tracking-[0.14em] font-medium transition-all hover:scale-[1.03] active:scale-[0.97] whitespace-nowrap"
                        style={{
                            backgroundColor: `${theme.accent}1f`,
                            color: theme.accent,
                            border: `1px solid ${theme.hairline}`,
                        }}
                    >
                        Create Yours
                    </button>
                </nav>

                {/* Mobile Row 2 / Desktop Left & Right Wing Pills */}
                <div className="order-2 sm:contents w-full flex items-center justify-between gap-2">
                    {!isCloudMode || isOwner ? (
                        <button
                            onClick={() => setIsDrawerOpen(true)}
                            className="pointer-events-auto sm:order-1 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-full text-[10px] sm:text-[11px] uppercase tracking-[0.12em] sm:tracking-[0.16em] border backdrop-blur-md transition-colors hover:bg-white/5 whitespace-nowrap"
                            style={{
                                backgroundColor: 'rgba(6, 8, 12, 0.78)',
                                borderColor: theme.hairline,
                                color: theme.ink,
                            }}
                        >
                            <List
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: theme.accent }}
                            />
                            <span className="sm:hidden">
                                Keepsakes ({activeSky.keepsakes.length})
                            </span>
                            <span className="hidden sm:inline">
                                All Keepsakes ({activeSky.keepsakes.length})
                            </span>
                        </button>
                    ) : (
                        <div
                            className="pointer-events-auto sm:order-1 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-full text-[10px] sm:text-[11px] uppercase tracking-[0.12em] sm:tracking-[0.16em] border backdrop-blur-md whitespace-nowrap"
                            style={{
                                backgroundColor: 'rgba(6, 8, 12, 0.78)',
                                borderColor: theme.hairline,
                                color: theme.muted,
                            }}
                        >
                            <Lock
                                className="w-3 h-3 shrink-0"
                                style={{ color: theme.accent }}
                            />
                            <span>
                                {activeSky.keepsakes.length}{' '}
                                {activeSky.keepsakes.length === 1 ? 'Keepsake' : 'Keepsakes'}
                            </span>
                        </div>
                    )}

                    {!isCloudMode ? (
                        <button
                            onClick={() => {
                                const next = !previewMidnight;
                                setPreviewMidnight(next);
                                if (next) {
                                    sound.playMidnightReveal();
                                } else {
                                    sound.playSoftClick();
                                }
                                showToast(
                                    next
                                        ? 'Midnight preview — click any floating light to open'
                                        : 'Returned to New Year’s Eve'
                                );
                            }}
                            className="pointer-events-auto sm:order-3 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-full text-[10px] sm:text-[11px] uppercase tracking-[0.12em] sm:tracking-[0.16em] border backdrop-blur-md transition-all whitespace-nowrap"
                            style={{
                                backgroundColor: previewMidnight
                                    ? `${theme.accent}22`
                                    : 'rgba(6, 8, 12, 0.78)',
                                borderColor: previewMidnight ? theme.accent : theme.hairline,
                                color: previewMidnight ? theme.accent : theme.ink,
                            }}
                        >
                            {previewMidnight ? (
                                <>
                                    <Lock className="w-3.5 h-3.5 shrink-0" />
                                    <span className="sm:hidden">Exit</span>
                                    <span className="hidden sm:inline">Exit Preview</span>
                                </>
                            ) : (
                                <>
                                    <Sparkles
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: theme.accent }}
                                    />
                                    <span>Preview Midnight</span>
                                </>
                            )}
                        </button>
                    ) : (
                        <div
                            className="pointer-events-auto sm:order-3 inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-full text-[10px] sm:text-[11px] uppercase tracking-[0.12em] sm:tracking-[0.16em] border backdrop-blur-md whitespace-nowrap"
                            style={{
                                backgroundColor: 'rgba(6, 8, 12, 0.78)',
                                borderColor: theme.hairline,
                                color: theme.muted,
                            }}
                        >
                            {isOwner ? (
                                <>
                                    <Lock
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: theme.accent }}
                                    />
                                    <span>
                                        {countdown.isPast ? 'Unsealed · XXVII' : 'Unlocks Jan 1 IST'}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <ShieldCheck
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: theme.accent }}
                                    />
                                    <span className="sm:hidden">Private</span>
                                    <span className="hidden sm:inline">Owner-only letters</span>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* ==================================================================== */}
            {/* MODAL 1: RELEASE A KEEPSAKE COMPOSER                                 */}
            {/* (Unmounts cleanly on submit so VesselFoldFlight takes over frame-0)  */}
            {/* ==================================================================== */}
            {!releaseCeremony && (
                <AnimatePresence>
                    {isComposeOpen && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.22 }}
                            className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3.5 sm:p-4"
                            onClick={() => !isSubmittingWish && setIsComposeOpen(false)}
                        >
                            <motion.div
                                ref={composeCardRef}
                                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 12, scale: 0.97 }}
                                transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden rounded-sm border"
                                style={{
                                    backgroundColor: '#0C0F16',
                                    borderColor: theme.hairline,
                                    color: theme.ink,
                                }}
                            >
                                {/* Fixed Header */}
                                <div
                                    className="shrink-0 flex items-start justify-between px-5 sm:px-8 pt-5 sm:pt-7 pb-4 border-b"
                                    style={{ borderColor: theme.hairline }}
                                >
                                    <div>
                                        <p
                                            className="text-[10px] uppercase tracking-[0.24em]"
                                            style={{ color: theme.accent }}
                                        >
                                            For {activeSky.ownerName}’s Sky
                                        </p>
                                        <h2 className="font-editorial text-3xl font-light mt-1">
                                            Release a Keepsake
                                        </h2>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setIsComposeOpen(false)}
                                        className="p-1.5 opacity-60 hover:opacity-100 transition-opacity"
                                        aria-label="Close"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>

                                {/* Scrollable Body */}
                                <form
                                    id="compose-wish-form"
                                    onSubmit={handleComposeSubmit}
                                    className="flex-1 overflow-y-auto px-5 sm:px-8 py-5 space-y-5 [color-scheme:dark]"
                                    style={
                                        {
                                            color: theme.ink,
                                            '--nc-accent': theme.accent,
                                        } as React.CSSProperties
                                    }
                                >
                                    {/* Vessel Picker */}
                                    <div>
                                        <label className="block text-[10px] uppercase tracking-[0.22em] opacity-60 mb-2.5">
                                            Choose Vessel
                                        </label>
                                        <div className="grid grid-cols-4 gap-2">
                                            {VESSELS.map((v) => {
                                                const selected = vessel === v.id;
                                                return (
                                                    <button
                                                        key={v.id}
                                                        type="button"
                                                        onClick={() => {
                                                            sound.playSoftClick();
                                                            setVessel(v.id);
                                                        }}
                                                        className="flex flex-col items-center py-3 px-1.5 rounded-sm border transition-all"
                                                        style={{
                                                            borderColor: selected
                                                                ? theme.accent
                                                                : 'rgba(255,255,255,0.09)',
                                                            backgroundColor: selected
                                                                ? `${theme.accent}14`
                                                                : 'rgba(255,255,255,0.02)',
                                                        }}
                                                    >
                                                        <VesselArtwork
                                                            vessel={v.id}
                                                            theme={theme}
                                                            size={28}
                                                        />
                                                        <span className="mt-1.5 text-[11px] font-medium text-center leading-tight">
                                                            {v.label.split(' ')[1]}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Intent Category */}
                                    <div>
                                        <label className="block text-[10px] uppercase tracking-[0.22em] opacity-60 mb-2">
                                            Intent
                                        </label>
                                        <div className="flex flex-wrap gap-2">
                                            {CATEGORIES.map((cat) => {
                                                const selected = category === cat;
                                                return (
                                                    <button
                                                        key={cat}
                                                        type="button"
                                                        onClick={() => {
                                                            sound.playSoftClick();
                                                            setCategory(cat);
                                                        }}
                                                        className="px-3 py-1.5 rounded-full text-[11px] border transition-all"
                                                        style={{
                                                            borderColor: selected
                                                                ? theme.accent
                                                                : 'rgba(255,255,255,0.12)',
                                                            backgroundColor: selected
                                                                ? `${theme.accent}18`
                                                                : 'transparent',
                                                            color: selected ? theme.accent : theme.ink,
                                                        }}
                                                    >
                                                        {cat}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Dark Nocturnal Note Input */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <label className="text-[10px] uppercase tracking-[0.22em] opacity-60">
                                                Your Note
                                            </label>
                                            <span className="font-mono-tech text-[10px] opacity-45">
                                                {message.length} / 320
                                            </span>
                                        </div>
                                        <textarea
                                            rows={4}
                                            required
                                            maxLength={320}
                                            value={message}
                                            onChange={(e) => setMessage(e.target.value)}
                                            placeholder="Write something worth unsealing at midnight..."
                                            className="nc-note-input w-full rounded-sm p-3.5 text-base sm:text-sm leading-relaxed bg-[#121621] text-[#F4EFE6] placeholder:text-[#F4EFE6]/35 border border-white/15 focus:outline-none resize-none transition-colors"
                                            style={{ caretColor: theme.accent }}
                                        />
                                        {(message.includes('<') || message.includes('>')) && (
                                            <p
                                                className="mt-1.5 text-[11px] opacity-75"
                                                style={{ color: theme.accent }}
                                            >
                                                Plain text only — HTML tags are stripped when you release.
                                            </p>
                                        )}
                                    </div>

                                    {/* Sender Name & Anonymous Toggle */}
                                    <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
                                        <div className="flex-1">
                                            <label className="block text-[10px] uppercase tracking-[0.22em] opacity-60 mb-1.5">
                                                Signature
                                            </label>
                                            <input
                                                type="text"
                                                disabled={isAnonymous}
                                                maxLength={24}
                                                value={isAnonymous ? 'Anonymous' : senderName}
                                                onChange={(e) => setSenderName(e.target.value)}
                                                placeholder="Your name"
                                                className={`nc-note-input w-full rounded-sm px-3.5 py-2.5 text-base sm:text-sm bg-[#121621] text-[#F4EFE6] placeholder:text-[#F4EFE6]/35 border border-white/15 focus:outline-none transition-colors ${isAnonymous ? 'opacity-40 cursor-not-allowed' : ''
                                                    }`}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsAnonymous(!isAnonymous)}
                                            className="px-4 py-2.5 rounded-sm text-xs border transition-colors"
                                            style={{
                                                borderColor: isAnonymous
                                                    ? theme.accent
                                                    : 'rgba(255,255,255,0.15)',
                                                color: isAnonymous ? theme.accent : theme.muted,
                                            }}
                                        >
                                            {isAnonymous ? 'Staying Anonymous' : 'Stay Anonymous'}
                                        </button>
                                    </div>
                                </form>

                                {/* Sticky Footer so LIGHT & RELEASE never clips */}
                                <div
                                    className="shrink-0 px-5 sm:px-8 pt-3.5 pb-5 border-t"
                                    style={{
                                        backgroundColor: '#0C0F16',
                                        borderColor: theme.hairline,
                                    }}
                                >
                                    <button
                                        type="submit"
                                        form="compose-wish-form"
                                        disabled={isSubmittingWish}
                                        className="w-full py-3.5 rounded-sm text-xs uppercase tracking-[0.22em] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
                                        style={{ backgroundColor: theme.accent, color: '#0B0B0D' }}
                                    >
                                        {isSubmittingWish ? 'Releasing…' : 'Light & Release'}
                                    </button>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>
            )}

            {/* ==================================================================== */}
            {/* MODAL 2: MUSEUM-GRADE KEEPSAKE LETTER REVEAL                         */}
            {/* ==================================================================== */}
            <AnimatePresence>
                {readingItem && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
                        onClick={() => setReadingId(null)}
                    >
                        <motion.div
                            key={readingItem.id}
                            initial={{ opacity: 0, y: 16, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.97 }}
                            transition={{ duration: 0.28 }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-lg rounded-sm bg-[#F6F0E4] text-[#1A1815] shadow-[0_36px_100px_rgba(0,0,0,0.8)] p-3 sm:p-4"
                        >
                            {/* Double Hairline Cotton-Paper Frame */}
                            <div className="border border-[#1A1815]/15 p-5 sm:p-8 relative">
                                <button
                                    onClick={() => setReadingId(null)}
                                    className="absolute top-4 right-4 p-1.5 text-[#1A1815]/50 hover:text-[#1A1815] transition-colors"
                                    aria-label="Close letter"
                                >
                                    <X className="w-4 h-4" />
                                </button>

                                {/* Header: Wax Seal + Postmark */}
                                <div className="flex items-center gap-3.5 pb-5 border-b border-[#1A1815]/12">
                                    <WaxSealEmblem color={theme.accentSoft} />
                                    <div>
                                        <div className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#1A1815]/55">
                                            Postmark · 01 Jan 2027 · 00:00 IST
                                        </div>
                                        <div className="mt-1 flex items-center gap-2 text-xs text-[#1A1815]/75">
                                            <span className="uppercase tracking-[0.14em] text-[10px] px-2 py-0.5 border border-[#1A1815]/20">
                                                {readingItem.category}
                                            </span>
                                            <span className="opacity-45">
                                                {readingIndex + 1} / {activeSky.keepsakes.length}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Editorial Serif Letter Body */}
                                <div className="py-7 min-h-[155px] max-h-[48dvh] overflow-y-auto flex items-center">
                                    {readingItem.message ? (
                                        <p className="w-full font-editorial text-xl sm:text-[26px] leading-[1.4] text-[#1A1815] whitespace-pre-line break-words">
                                            “{readingItem.message}”
                                        </p>
                                    ) : (
                                        <p className="w-full font-editorial italic text-lg text-[#1A1815]/55">
                                            This letter is still sealed until 01 Jan 2027 · 00:00 IST.
                                        </p>
                                    )}
                                </div>

                                {/* Handwritten Signature + Prev / Next */}
                                <div className="pt-4 border-t border-[#1A1815]/12 flex items-end justify-between">
                                    <div>
                                        <span className="block text-[10px] uppercase tracking-[0.2em] text-[#1A1815]/45">
                                            With warmth,
                                        </span>
                                        <span className="font-script text-3xl text-[#1A1815]">
                                            —{' '}
                                            {readingItem.isAnonymous
                                                ? 'Anonymous'
                                                : readingItem.senderName}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => stepLetter(-1)}
                                            className="p-2 rounded-full border border-[#1A1815]/20 hover:bg-[#1A1815]/5 transition-colors"
                                            aria-label="Previous keepsake"
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => stepLetter(1)}
                                            className="p-2 rounded-full border border-[#1A1815]/20 hover:bg-[#1A1815]/5 transition-colors"
                                            aria-label="Next keepsake"
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ==================================================================== */}
            {/* MODAL 3: CREATE YOUR SKY                                             */}
            {/* ==================================================================== */}
            <AnimatePresence>
                {isCreateOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4"
                        onClick={() => setIsCreateOpen(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-sm border p-6 sm:p-7 [color-scheme:dark]"
                            style={{
                                backgroundColor: '#0C0F16',
                                borderColor: theme.hairline,
                                color: theme.ink,
                            }}
                        >
                            <div
                                className="flex items-center justify-between pb-4 border-b"
                                style={{ borderColor: theme.hairline }}
                            >
                                <h2 className="font-editorial text-3xl font-light">
                                    Create Your Sky
                                </h2>
                                <button
                                    onClick={() => setIsCreateOpen(false)}
                                    className="p-1 opacity-60 hover:opacity-100"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form
                                onSubmit={handleCreateSky}
                                className="mt-5 space-y-4"
                                style={
                                    {
                                        color: theme.ink,
                                        '--nc-accent': theme.accent,
                                    } as React.CSSProperties
                                }
                            >
                                <div>
                                    <label className="block text-[10px] uppercase tracking-[0.22em] opacity-60 mb-1.5">
                                        Your Name
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={22}
                                        value={newOwner}
                                        onChange={(e) => setNewOwner(e.target.value)}
                                        placeholder="e.g. Aanya"
                                        className="nc-note-input w-full rounded-sm px-3.5 py-2.5 text-sm bg-[#121621] text-[#F4EFE6] placeholder:text-[#F4EFE6]/35 border border-white/15 focus:outline-none transition-colors"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[10px] uppercase tracking-[0.22em] opacity-60 mb-1.5">
                                        Prompt for Friends
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={95}
                                        value={newPrompt}
                                        onChange={(e) => setNewPrompt(e.target.value)}
                                        className="nc-note-input w-full rounded-sm px-3.5 py-2.5 text-sm bg-[#121621] text-[#F4EFE6] placeholder:text-[#F4EFE6]/35 border border-white/15 focus:outline-none transition-colors"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[10px] uppercase tracking-[0.22em] opacity-60 mb-2">
                                        Atmosphere
                                    </label>
                                    <div className="grid grid-cols-3 gap-2.5">
                                        {Object.values(THEMES).map((t) => {
                                            const selected = newTheme === t.id;
                                            return (
                                                <button
                                                    key={t.id}
                                                    type="button"
                                                    onClick={() => {
                                                        sound.playSoftClick();
                                                        setNewTheme(t.id);
                                                    }}
                                                    className="rounded-sm border overflow-hidden text-left transition-all duration-200 hover:scale-[1.02]"
                                                    style={{
                                                        borderColor: selected
                                                            ? t.accent
                                                            : 'rgba(255,255,255,0.12)',
                                                        boxShadow: selected
                                                            ? `0 0 0 1px ${t.accent}55, 0 8px 20px -8px ${t.glow}88`
                                                            : 'none',
                                                    }}
                                                >
                                                    {/* Mini Live Sky Preview */}
                                                    <div
                                                        className="relative h-14 w-full overflow-hidden"
                                                        style={{
                                                            background: `linear-gradient(180deg, ${t.skyTop} 0%, ${t.skyMid} 52%, ${t.skyHorizon} 72%, ${t.waterBottom} 100%)`,
                                                        }}
                                                    >
                                                        <div
                                                            className="absolute left-1/2 -translate-x-1/2 bottom-[20%] w-16 h-6 rounded-full blur-md opacity-70"
                                                            style={{ backgroundColor: t.glow }}
                                                        />
                                                        <div
                                                            className="absolute left-0 right-0 bottom-[26%] h-px opacity-60"
                                                            style={{ backgroundColor: t.accent }}
                                                        />
                                                        <span className="absolute top-2.5 left-3 w-1 h-1 rounded-full bg-white/75" />
                                                        <span className="absolute top-4 right-3 w-[3px] h-[3px] rounded-full bg-white/60" />
                                                        <span className="absolute top-2 right-7 w-[2px] h-[2px] rounded-full bg-white/45" />
                                                        <span
                                                            className="absolute left-1/2 -translate-x-1/2 bottom-[36%] w-2.5 h-3 rounded-full"
                                                            style={{
                                                                backgroundColor: t.accent,
                                                                boxShadow: `0 0 10px 2px ${t.glow}`,
                                                            }}
                                                        />
                                                        <span
                                                            className="absolute left-1/2 -translate-x-1/2 bottom-0 w-3 h-[24%] opacity-45 blur-[2px]"
                                                            style={{
                                                                background: `linear-gradient(180deg, ${t.glow}, transparent)`,
                                                            }}
                                                        />
                                                    </div>

                                                    {/* Theme label + swatch dots */}
                                                    <div
                                                        className="px-2.5 py-2 flex flex-col gap-1.5"
                                                        style={{ backgroundColor: t.waterTop }}
                                                    >
                                                        <div className="flex items-center gap-1.5">
                                                            <span
                                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                style={{ backgroundColor: t.accent }}
                                                            />
                                                            <span
                                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                style={{
                                                                    backgroundColor: t.glow,
                                                                    opacity: 0.9,
                                                                }}
                                                            />
                                                            <span
                                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                style={{ backgroundColor: t.skyHorizon }}
                                                            />
                                                        </div>
                                                        <span
                                                            className="text-[11px] leading-tight font-medium"
                                                            style={{ color: selected ? t.accent : t.ink }}
                                                        >
                                                            {t.name}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={isCreatingSky}
                                    className="w-full mt-2 py-3 rounded-sm text-xs uppercase tracking-[0.22em] font-medium disabled:opacity-50 transition-colors duration-300"
                                    style={{
                                        backgroundColor: (THEMES[newTheme] || theme).accent,
                                        color: '#0B0B0D',
                                        boxShadow: `0 8px 24px -8px ${(THEMES[newTheme] || theme).glow}66`,
                                    }}
                                >
                                    {isCreatingSky
                                        ? 'Creating Your Sky…'
                                        : 'Open My Observatory'}
                                </button>

                                {isFirebaseConfigured && authUser && authUser.isAnonymous && (
                                    <button
                                        type="button"
                                        onClick={handleGoogleConnect}
                                        disabled={isConnectingGoogle}
                                        className="w-full py-2.5 rounded-sm text-[11px] border border-white/15 hover:bg-white/5 transition-colors text-white/75"
                                    >
                                        {isConnectingGoogle
                                            ? 'Connecting…'
                                            : 'Optional: Link Google Account (access on any device)'}
                                    </button>
                                )}

                                {!isFirebaseConfigured && (
                                    <p className="text-[11px] text-center opacity-50 pt-1">
                                        Demo mode (local storage) · Add Firebase keys in{' '}
                                        <code className="font-mono-tech">.env</code> for cloud
                                        privacy.
                                    </p>
                                )}
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ==================================================================== */}
            {/* MODAL 4: SHARE & 9:16 INSTAGRAM STORY PREVIEW CARD                   */}
            {/* ==================================================================== */}
            <AnimatePresence>
                {isShareOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
                        onClick={() => setIsShareOpen(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-md rounded-sm border p-6"
                            style={{
                                backgroundColor: '#0C0F16',
                                borderColor: theme.hairline,
                                color: theme.ink,
                            }}
                        >
                            <div
                                className="flex items-center justify-between pb-4 border-b"
                                style={{ borderColor: theme.hairline }}
                            >
                                <h2 className="font-editorial text-2xl font-light">
                                    Share Your Sky
                                </h2>
                                <button
                                    onClick={() => setIsShareOpen(false)}
                                    className="p-1 opacity-60 hover:opacity-100"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* 9:16 Miniature Instagram Story Preview Card */}
                            <div className="my-5 flex justify-center">
                                <div
                                    className="w-[216px] aspect-[9/16] rounded-sm border relative overflow-hidden flex flex-col items-center justify-between p-5 text-center shadow-2xl"
                                    style={{
                                        background: `linear-gradient(180deg, ${theme.skyTop} 0%, ${theme.skyMid} 52%, ${theme.skyHorizon} 75%, ${theme.waterTop} 75.5%, ${theme.waterBottom} 100%)`,
                                        borderColor: theme.hairline,
                                    }}
                                >
                                    {/* Mini Atmospheric Background Layer */}
                                    <div
                                        className="absolute inset-0 pointer-events-none"
                                        aria-hidden="true"
                                    >
                                        {[
                                            { x: 14, y: 12, s: 2, o: 0.7 },
                                            { x: 82, y: 10, s: 1.5, o: 0.6 },
                                            { x: 26, y: 21, s: 1.5, o: 0.5 },
                                            { x: 68, y: 19, s: 2, o: 0.8 },
                                            { x: 10, y: 34, s: 1.5, o: 0.45 },
                                            { x: 88, y: 32, s: 1.5, o: 0.55 },
                                            { x: 46, y: 14, s: 1, o: 0.45 },
                                            { x: 18, y: 58, s: 1.5, o: 0.55 },
                                            { x: 84, y: 56, s: 1.5, o: 0.5 },
                                            { x: 34, y: 66, s: 1, o: 0.4 },
                                            { x: 74, y: 65, s: 1.5, o: 0.5 },
                                        ].map((st, idx) => (
                                            <span
                                                key={idx}
                                                className="absolute rounded-full nc-twinkle"
                                                style={{
                                                    left: `${st.x}%`,
                                                    top: `${st.y}%`,
                                                    width: `${st.s}px`,
                                                    height: `${st.s}px`,
                                                    backgroundColor: theme.ink,
                                                    opacity: st.o,
                                                    animationDelay: `${idx * 0.4}s`,
                                                }}
                                            />
                                        ))}

                                        <div
                                            className="absolute top-[16%] left-[12%] w-16 h-[1px] rotate-[24deg] opacity-70"
                                            style={{
                                                background: `linear-gradient(90deg, transparent 0%, ${theme.accent}66 50%, ${theme.ink} 100%)`,
                                            }}
                                        >
                                            <span
                                                className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full"
                                                style={{
                                                    backgroundColor: theme.ink,
                                                    boxShadow: `0 0 6px 1px ${theme.accent}`,
                                                }}
                                            />
                                        </div>

                                        <span
                                            className="absolute top-[25%] left-[16%] w-2 h-2.5 rounded-full opacity-85"
                                            style={{
                                                backgroundColor: theme.accent,
                                                boxShadow: `0 0 12px 3px ${theme.glow}`,
                                            }}
                                        />
                                        <span
                                            className="absolute top-[28%] right-[16%] w-1.5 h-2 rounded-full opacity-75"
                                            style={{
                                                backgroundColor: theme.ink,
                                                boxShadow: `0 0 10px 2px ${theme.accent}`,
                                            }}
                                        />
                                        <span
                                            className="absolute top-[60%] left-[21%] w-1.5 h-2 rounded-full opacity-70"
                                            style={{
                                                backgroundColor: theme.accent,
                                                boxShadow: `0 0 10px 2px ${theme.glow}`,
                                            }}
                                        />
                                        <span
                                            className="absolute top-[59%] right-[22%] w-2 h-2.5 rounded-full opacity-80"
                                            style={{
                                                backgroundColor: theme.accent,
                                                boxShadow: `0 0 12px 3px ${theme.glow}`,
                                            }}
                                        />

                                        <div
                                            className="absolute left-1/2 -translate-x-1/2 bottom-[20%] w-[190px] h-[70px] rounded-full blur-2xl opacity-35"
                                            style={{ backgroundColor: theme.glow }}
                                        />

                                        <svg
                                            viewBox="0 0 216 32"
                                            preserveAspectRatio="none"
                                            className="absolute left-0 right-0 bottom-[24.5%] w-full h-7"
                                        >
                                            <path
                                                d="M0 32 L0 20 Q42 8 84 18 T156 14 T216 20 L216 32 Z"
                                                fill={theme.waterTop}
                                                opacity="0.9"
                                            />
                                        </svg>

                                        <div
                                            className="absolute left-0 right-0 bottom-[24.5%] h-px opacity-55"
                                            style={{
                                                background: `linear-gradient(90deg, transparent 0%, ${theme.accent} 50%, transparent 100%)`,
                                            }}
                                        />

                                        <div className="absolute left-0 right-0 bottom-0 h-[24.5%] overflow-hidden">
                                            <span
                                                className="absolute top-0 left-[21%] w-4 h-[75%] blur-[5px] opacity-30"
                                                style={{
                                                    background: `linear-gradient(180deg, ${theme.glow}, transparent)`,
                                                }}
                                            />
                                            <span
                                                className="absolute top-0 right-[22%] w-4 h-[75%] blur-[5px] opacity-30"
                                                style={{
                                                    background: `linear-gradient(180deg, ${theme.glow}, transparent)`,
                                                }}
                                            />
                                            <span
                                                className="absolute top-[24%] left-[18%] w-12 h-px opacity-25 nc-ripple"
                                                style={{
                                                    background: `linear-gradient(90deg, transparent, ${theme.accent}, transparent)`,
                                                }}
                                            />
                                            <span
                                                className="absolute top-[48%] right-[16%] w-14 h-px opacity-20 nc-ripple"
                                                style={{
                                                    background: `linear-gradient(90deg, transparent, ${theme.accent}, transparent)`,
                                                    animationDelay: '1.8s',
                                                }}
                                            />
                                        </div>
                                    </div>

                                    {/* Foreground Brand & Title */}
                                    <span className="relative z-10 font-editorial italic text-sm opacity-90">
                                        nocturne ’27
                                    </span>

                                    <div className="relative z-10 py-4 flex items-center justify-center">
                                        <div
                                            className="absolute w-40 h-40 rounded-full border border-dashed opacity-25 nc-spin-center"
                                            style={{ borderColor: theme.accent }}
                                        />
                                        <div
                                            className="w-32 h-32 rounded-full border mx-auto flex flex-col items-center justify-center px-3 backdrop-blur-[1px]"
                                            style={{
                                                borderColor: theme.hairline,
                                                backgroundColor: 'rgba(6, 8, 14, 0.28)',
                                                boxShadow: `0 0 32px -12px ${theme.glow}66`,
                                            }}
                                        >
                                            <span
                                                className="text-[8px] uppercase tracking-[0.22em]"
                                                style={{ color: theme.accent }}
                                            >
                                                XXVI → XXVII
                                            </span>
                                            <span className="font-editorial text-xl leading-tight mt-1">
                                                {activeSky.ownerName}’s Sky
                                            </span>
                                        </div>
                                    </div>

                                    <div className="relative z-10 pb-1">
                                        <div className="font-mono-tech text-[11px] tracking-widest">
                                            {String(countdown.days).padStart(2, '0')}d :{' '}
                                            {String(countdown.hours).padStart(2, '0')}h :{' '}
                                            {String(countdown.mins).padStart(2, '0')}m
                                        </div>
                                        <div className="text-[9px] uppercase tracking-[0.18em] opacity-65 mt-1">
                                            {activeSky.keepsakes.length}{' '}
                                            {activeSky.keepsakes.length === 1
                                                ? 'keepsake'
                                                : 'keepsakes'}{' '}
                                            adrift
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Copy Link Row */}
                            <div className="flex items-center gap-2">
                                <input
                                    readOnly
                                    value={shareUrl}
                                    className="flex-1 rounded-sm px-3 py-2.5 text-xs font-mono-tech bg-white/[0.04] border border-white/12 text-white/75 focus:outline-none"
                                />
                                <button
                                    onClick={handleCopyShare}
                                    className="px-4 py-2.5 rounded-sm text-xs uppercase tracking-[0.16em] font-medium inline-flex items-center gap-1.5"
                                    style={{ backgroundColor: theme.accent, color: '#0B0B0D' }}
                                >
                                    {copied ? (
                                        <Check className="w-3.5 h-3.5" />
                                    ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>{copied ? 'Copied' : 'Copy'}</span>
                                </button>
                            </div>

                            {/* Privacy & Cross-device Google Sync */}
                            {isFirebaseConfigured && (
                                <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5">
                                    <div className="flex items-center gap-2 text-[11px] opacity-65">
                                        <ShieldCheck
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: theme.accent }}
                                        />
                                        <span>
                                            Friends can send wishes here, but only you can read the
                                            messages.
                                        </span>
                                    </div>
                                    {authUser?.isAnonymous ? (
                                        <button
                                            type="button"
                                            onClick={handleGoogleConnect}
                                            disabled={isConnectingGoogle}
                                            className="w-full py-2 rounded-sm text-[11px] border border-white/15 hover:bg-white/5 transition-colors"
                                        >
                                            {isConnectingGoogle
                                                ? 'Connecting Google…'
                                                : 'Save my sky with Google (phone + laptop sync)'}
                                        </button>
                                    ) : authUser ? (
                                        <div className="flex items-center justify-between text-[11px] opacity-70 px-1">
                                            <span className="truncate">
                                                Synced: {authUser.email || authUser.displayName}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={handleSignOut}
                                                className="inline-flex items-center gap-1 hover:opacity-100 opacity-75 ml-2 shrink-0"
                                            >
                                                <LogOut className="w-3 h-3" />
                                                <span>Sign out</span>
                                            </button>
                                        </div>
                                    ) : null}
                                </div>
                            )}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ==================================================================== */}
            {/* ALL KEEPSAKES SLIDE-OVER DRAWER                                      */}
            {/* ==================================================================== */}
            <AnimatePresence>
                {isDrawerOpen && (!isCloudMode || isOwner) && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40 bg-black/65 flex justify-start"
                        onClick={() => setIsDrawerOpen(false)}
                    >
                        <motion.aside
                            initial={{ x: '-100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '-100%' }}
                            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-sm h-full border-r p-6 overflow-y-auto [color-scheme:dark]"
                            style={{
                                backgroundColor: '#0A0D13',
                                borderColor: theme.hairline,
                                color: theme.ink,
                            }}
                        >
                            <div
                                className="flex items-center justify-between pb-4 border-b"
                                style={{ borderColor: theme.hairline }}
                            >
                                <div>
                                    <h2 className="font-editorial text-2xl font-light">
                                        Sky Ledger
                                    </h2>
                                    <p className="text-[11px] opacity-55 mt-0.5">
                                        {activeSky.keepsakes.length}{' '}
                                        {activeSky.keepsakes.length === 1
                                            ? 'keepsake'
                                            : 'keepsakes'}{' '}
                                        in {activeSky.ownerName}’s sky
                                    </p>
                                </div>
                                <button
                                    onClick={() => setIsDrawerOpen(false)}
                                    className="p-1 opacity-60 hover:opacity-100"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {myCloudSkies.length > 0 && (
                                <div className="mt-4 pb-3 border-b border-white/10">
                                    <p className="text-[10px] uppercase tracking-[0.2em] opacity-45 mb-2">
                                        Your Skies
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {myCloudSkies.map((s) => (
                                            <button
                                                key={s.slug}
                                                onClick={() => {
                                                    setActiveSlug(s.slug);
                                                    setPreviewMidnight(false);
                                                    setIsDrawerOpen(false);
                                                    setSkyUrl(s.slug);
                                                }}
                                                className="px-2.5 py-1 rounded-full text-[11px] border transition-colors"
                                                style={{
                                                    borderColor:
                                                        activeSlug === s.slug
                                                            ? theme.accent
                                                            : 'rgba(255,255,255,0.14)',
                                                    color:
                                                        activeSlug === s.slug ? theme.accent : theme.ink,
                                                }}
                                            >
                                                {s.ownerName}’s Sky
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="mt-4 divide-y divide-white/10">
                                {activeSky.keepsakes.map((item) => {
                                    const isOpened = !!openedIds[item.id];
                                    return (
                                        <button
                                            key={item.id}
                                            onClick={() => {
                                                setIsDrawerOpen(false);
                                                handleKeepsakeClick(item);
                                            }}
                                            className="w-full py-3.5 flex items-center justify-between text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-sm transition-colors"
                                        >
                                            <div className="flex items-center gap-3">
                                                <VesselArtwork
                                                    vessel={item.vessel}
                                                    theme={theme}
                                                    isUnlocked={isUnlocked}
                                                    isOpened={isOpened}
                                                    size={24}
                                                />
                                                <div>
                                                    <div className="text-sm font-medium">
                                                        {item.isAnonymous ? 'Anonymous' : item.senderName}
                                                    </div>
                                                    <div className="text-[11px] opacity-50">
                                                        {item.category}
                                                    </div>
                                                </div>
                                            </div>
                                            <span
                                                className="text-[10px] uppercase tracking-[0.16em]"
                                                style={{ color: theme.accent }}
                                            >
                                                {isCloudMode && !isOwner ? (
                                                    <Lock className="w-3.5 h-3.5 opacity-60" />
                                                ) : isUnlocked ? (
                                                    isOpened ? (
                                                        'Read'
                                                    ) : (
                                                        'Open'
                                                    )
                                                ) : (
                                                    <Lock className="w-3.5 h-3.5 opacity-60" />
                                                )}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </motion.aside>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Single-Motion Fold & Flight: Form -> Exact Vessel Shape -> Sky Slot */}
            <VesselFoldFlight
                ceremony={releaseCeremony}
                theme={theme}
                slotCoordsRef={slotCoordsRef}
                onComplete={handleCeremonyComplete}
            />

            {/* ==================================================================== */}
            {/* POST-RELEASE VIRAL POPUP: INVITE USER TO CREATE THEIR OWN SKY        */}
            {/* ==================================================================== */}
            <AnimatePresence>
                {isPostReleasePromptOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
                        onClick={() => setIsPostReleasePromptOpen(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 18, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.96 }}
                            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-sm rounded-sm border p-6 sm:p-7 text-center relative overflow-hidden"
                            style={{
                                backgroundColor: '#0B0E15',
                                borderColor: theme.hairline,
                                color: theme.ink,
                                boxShadow: `0 28px 80px rgba(0,0,0,0.75), 0 0 60px -24px ${theme.glow}55`,
                            }}
                        >
                            {/* Soft top ambient halo */}
                            <div
                                className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-24 rounded-full blur-2xl opacity-30 pointer-events-none"
                                style={{ backgroundColor: theme.glow }}
                            />

                            <button
                                onClick={() => setIsPostReleasePromptOpen(false)}
                                className="absolute top-3.5 right-3.5 p-1.5 opacity-55 hover:opacity-100 transition-opacity"
                                aria-label="Close"
                            >
                                <X className="w-4 h-4" />
                            </button>

                            <div className="relative z-10 flex flex-col items-center">
                                <div
                                    className="w-10 h-10 rounded-full border flex items-center justify-center mb-4"
                                    style={{
                                        borderColor: theme.hairline,
                                        backgroundColor: `${theme.accent}14`,
                                    }}
                                >
                                    <Sparkles className="w-4 h-4" style={{ color: theme.accent }} />
                                </div>

                                <p
                                    className="text-[10px] uppercase tracking-[0.26em]"
                                    style={{ color: theme.accent }}
                                >
                                    Your wish is now in the sky
                                </p>

                                <h2 className="font-editorial text-3xl font-light mt-2 leading-tight">
                                    Loved this <span className="italic">experience?</span>
                                </h2>

                                <p
                                    className="mt-2.5 text-xs sm:text-[13px] font-light leading-relaxed max-w-[260px]"
                                    style={{ color: theme.muted, textWrap: 'balance' }}
                                >
                                    Want to see what others have to say to you before 2027? Create your own private Midnight Sky.
                                </p>

                                <button
                                    onClick={() => {
                                        sound.playSoftClick();
                                        setIsPostReleasePromptOpen(false);
                                        if (authUser?.displayName && !newOwner) {
                                            setNewOwner(authUser.displayName.split(' ')[0]);
                                        }
                                        setIsCreateOpen(true);
                                    }}
                                    className="w-full mt-6 py-3 rounded-full text-xs uppercase tracking-[0.2em] font-medium transition-transform hover:scale-[1.02] active:scale-[0.98]"
                                    style={{
                                        backgroundColor: theme.accent,
                                        color: '#0B0B0D',
                                        boxShadow: `0 10px 28px -8px ${theme.glow}66`,
                                    }}
                                >
                                    Create Your Own Sky
                                </button>

                                <button
                                    onClick={() => setIsPostReleasePromptOpen(false)}
                                    className="mt-3 text-[11px] uppercase tracking-[0.16em] opacity-50 hover:opacity-85 transition-opacity"
                                >
                                    Maybe later
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ==================================================================== */}
            {/* UNDERSTATED FLOATING TOAST (DEAD-CENTER & MOBILE-SAFE)               */}
            {/* ==================================================================== */}
            <div className="fixed inset-x-4 bottom-[max(7rem,calc(env(safe-area-inset-bottom)+6.25rem))] sm:bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-50 flex justify-center pointer-events-none">
                <AnimatePresence mode="wait">
                    {toast && (
                        <motion.div
                            key={toast}
                            initial={{ opacity: 0, y: 10, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.98 }}
                            transition={{ duration: 0.2 }}
                            className="max-w-md px-5 py-2.5 rounded-full border text-xs tracking-wide text-center leading-snug shadow-xl"
                            style={{
                                backgroundColor: 'rgba(8, 10, 15, 0.94)',
                                borderColor: theme.hairline,
                                color: theme.ink,
                            }}
                        >
                            {toast}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}