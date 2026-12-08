import { getIronSession, SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import bcrypt from "bcrypt";

import { db } from "@/lib/db";
import { getTenantInternalSlug } from "@/lib/tenants";

// --- Session Configuration ---

export interface SessionData {
    tenantSlug?: string;
    isLoggedIn: boolean;
    isSuperAdmin?: boolean;
    superAdminId?: string;
    tokenVersion?: number;
}

class AuthenticationError extends Error {}

function getSessionOptions(): SessionOptions {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.trim().length < 32) {
        throw new Error("SESSION_SECRET must contain at least 32 characters.");
    }

    return {
        password: secret,
        cookieName: "mtbr_session",
        cookieOptions: {
            secure: process.env.NODE_ENV === "production",
        },
    };
}

export async function getSession() {
    const options = getSessionOptions();
    const cookieStore = await cookies();
    return getIronSession<SessionData>(cookieStore, options);
}

// --- Password Management ---

const SALT_ROUNDS = 12;

export async function hashPassword(plainText: string): Promise<string> {
    return bcrypt.hash(plainText, SALT_ROUNDS);
}

export async function verifyPassword(plainText: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plainText, hash);
}

// --- Memorable Password Generator ---

const ITALIAN_NOUNS = ["Montagna", "Sentiero", "Foresta", "Roccia", "Lago", "Fiume", "Valle", "Cima", "Neve", "Sole", "Luna", "Stella", "Vento", "Amico", "Tempo", "Vita", "Cuore", "Mare", "Terra", "Fuoco"];
const ITALIAN_ADJECTIVES = ["Grande", "Piccolo", "Forte", "Veloc", "Lento", "Alto", "Basso", "Nuovo", "Vecchio", "Bello", "Brutto", "Buono", "Cattivo", "Dolce", "Amaro", "Freddo", "Caldo", "Scuro", "Chiaro"];
const ENGLISH_NOUNS = ["Trail", "Bike", "Ride", "Jump", "Drop", "Turn", "Flow", "Rock", "Root", "Dirt"];

export function generateSecureItalianPassword(): string {
    const getWord = (list: string[]) => list[Math.floor(Math.random() * list.length)];

    const w1 = getWord(ITALIAN_NOUNS);
    const w2 = getWord(ITALIAN_ADJECTIVES);
    const w3 = getWord(ENGLISH_NOUNS);

    const num = Math.floor(Math.random() * 9000) + 1000;

    return `${w1}-${w2}-${w3}-${num}`;
}

export function isAuthenticationError(error: unknown): error is Error {
    return error instanceof AuthenticationError;
}

async function validateSuperAdmin(session: SessionData) {
    if (session.isLoggedIn !== true || session.isSuperAdmin !== true || !session.superAdminId) {
        throw new AuthenticationError("Unauthorized");
    }

    const admin = await db.superAdmin.findUnique({
        where: { id: session.superAdminId },
        select: { tokenVersion: true },
    });

    if (!admin || admin.tokenVersion !== session.tokenVersion) {
        throw new AuthenticationError("Session invalid. Please log in again.");
    }
}

export async function ensureSuperAdmin() {
    const session = await getSession();
    await validateSuperAdmin(session);
    return session;
}

export async function ensureTenantAuthenticated(slug: string) {
    const session = await getSession();
    if (session.isLoggedIn !== true || typeof slug !== "string" || !slug) {
        throw new AuthenticationError("Unauthorized: Please log in.");
    }

    const tenantSlug = await getTenantInternalSlug(slug);
    if (!tenantSlug) {
        throw new AuthenticationError("Forbidden: You do not have access to this tenant.");
    }

    if (session.isSuperAdmin === true) {
        await validateSuperAdmin(session);
    } else {
        if (session.tenantSlug !== tenantSlug) {
            throw new AuthenticationError("Forbidden: You do not have access to this tenant.");
        }

        const tenant = await db.tenant.findUnique({
            where: { slug: tenantSlug },
            select: { tokenVersion: true },
        });
        if (!tenant || tenant.tokenVersion !== session.tokenVersion) {
            throw new AuthenticationError("Session invalid. Please log in again.");
        }
    }

    return { session, tenantSlug };
}
