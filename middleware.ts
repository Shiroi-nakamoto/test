import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ACCESS_COOKIE_NAME } from './lib/auth';

function extractDataFromCookie(value: string): { code: string; owner: string; level?: number } {
    const raw = decodeURIComponent(value);
    const parts = raw.split('|');
    if (parts.length >= 3) {
        return { code: parts[0], owner: parts[1], level: parseInt(parts[2], 10) };
    }
    if (parts.length === 2) {
        return { code: parts[0], owner: parts[1] };
    }
    return { code: parts[0], owner: '' };
}

export async function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Allow access to the gateway page and public assets
    if (
        pathname === '/access' ||
        pathname.startsWith('/api/') ||
        pathname.includes('.') || // Static files
        pathname.startsWith('/_next/')
    ) {
        return NextResponse.next();
    }

    const rawCookie = request.cookies.get(ACCESS_COOKIE_NAME)?.value;
    let accessLevel = 0;

    if (rawCookie) {
        const data = extractDataFromCookie(rawCookie);
        if (data.level !== undefined && data.level > 0) {
            accessLevel = data.level;
        } else if (data.code) {
            // Legacy cookie (doesn't have level). We allow them through for now so AuthProvider can upgrade the cookie.
            // We'll give them temporary level 2 in middleware to not block them from any page.
            // AuthProvider will verify the real level and restrict them if needed.
            accessLevel = 2;
        }
    }

    // No code or invalid code -> Redirect to gateway
    if (accessLevel === 0) {
        return NextResponse.redirect(new URL('/access', request.url));
    }

    // Level 1: Only Homepage (/) and Dashboard paths
    if (accessLevel === 1) {
        const allowedPaths = ['/', '/dashboard', '/maps', '/brawlers', '/teams'];
        const isAllowed = allowedPaths.some(
            (path) => pathname === path || pathname.startsWith(path + '/')
        );

        if (!isAllowed) {
            return NextResponse.redirect(new URL('/', request.url));
        }
    }

    // Level 2 & 3: All pages allowed.
    return NextResponse.next();
}

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico).*)',
    ],
};

// update v1.1
