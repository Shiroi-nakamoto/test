'use client';


import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from '@/lib/i18n';

export default function AccessPage() {
    const { t } = useTranslation();
    const [username, setUsername] = useState('');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { login, accessLevel, isLoading } = useAuth();
    const router = useRouter();
    const redirected = useRef(false);

    // If already authenticated, redirect immediately (only once)
    useEffect(() => {
        if (!isLoading && accessLevel > 0 && !redirected.current) {
            redirected.current = true;
            router.replace('/');
        }
    }, [accessLevel, isLoading, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;
        setIsSubmitting(true);
        setError('');

        const result = await login(code.trim(), username.trim());
        if (result.success) {
            redirected.current = true;
            router.replace('/');
        } else {
            setError(result.error || t('access.denied'));
            setIsSubmitting(false);
        }
    };

    // Show spinner only while checking existing session
    if (isLoading) {
        return (
            <div className="min-h-[80vh] flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            </div>
        );
    }

    // Already logged in – show nothing while redirecting
    if (accessLevel > 0) {
        return null;
    }

    return (
        <div className="min-h-[80vh] flex flex-col items-center justify-center relative overflow-hidden">
            {/* Background glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/10 blur-[140px] rounded-full pointer-events-none" />

            <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                className="w-full max-w-md z-10"
            >
                {/* Title */}
                <div className="text-center mb-10">
                    <motion.h1
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.15, duration: 0.45 }}
                        className="text-6xl font-black italic tracking-tighter mb-4"
                    >
                        <span className="text-white">L.U.N.E</span>
                        <span className="ml-3 text-transparent bg-clip-text bg-gradient-to-r from-white via-primary to-secondary pr-2">
                            ACCESS
                        </span>
                    </motion.h1>
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.3 }}
                        className="text-gray-400 font-medium"
                    >
                        {t('access.subtitle')}
                    </motion.p>
                </div>

                {/* Card */}
                <div className="bg-black/40 backdrop-blur-xl border border-white/10 p-8 rounded-3xl shadow-2xl relative">
                    <div className="absolute inset-x-0 -bottom-px h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* Username field */}
                        <div>
                            <label
                                htmlFor="access-username"
                                className="block text-xs font-bold uppercase tracking-widest text-primary mb-2 ml-1"
                            >
                                {t('access.username')}
                            </label>
                            <div className="relative group">
                                <input
                                    id="access-username"
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder={t('access.usernamePlaceholder')}
                                    autoComplete="username"
                                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 text-base font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all duration-300 group-hover:bg-white/10"
                                    required
                                />
                            </div>
                        </div>

                        {/* Code field */}
                        <div>
                            <label
                                htmlFor="access-code"
                                className="block text-xs font-bold uppercase tracking-widest text-primary mb-2 ml-1"
                            >
                                {t('access.code')}
                            </label>
                            <div className="relative group">
                                <input
                                    id="access-code"
                                    type="password"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    placeholder="••••••••••••"
                                    autoComplete="current-password"
                                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 text-xl tracking-[0.3em] font-mono text-center focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all duration-300 group-hover:bg-white/10"
                                    required
                                />
                            </div>
                        </div>

                        {/* Error message */}
                        <AnimatePresence mode="wait">
                            {error && (
                                <motion.div
                                    key="error"
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl text-sm font-medium text-center"
                                >
                                    {error}
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Submit button */}
                        <button
                            type="submit"
                            disabled={isSubmitting || !code || !username}
                            className={`w-full relative overflow-hidden group py-4 rounded-2xl font-bold text-lg transition-all duration-300 ${isSubmitting || !code || !username
                                ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                                : 'bg-white text-black hover:scale-[1.02] active:scale-[0.98]'
                                }`}
                        >
                            {isSubmitting ? (
                                <div className="flex items-center justify-center gap-2">
                                    <div className="w-4 h-4 border-2 border-black/20 border-t-black rounded-full animate-spin" />
                                    <span>{t('access.verifying')}</span>
                                </div>
                            ) : (
                                <span>{t('access.submit')}</span>
                            )}
                        </button>
                    </form>
                </div>

                <p className="text-center mt-8 text-gray-600 text-xs font-bold uppercase tracking-widest">
                    {t('access.footer')}
                </p>
            </motion.div>
        </div>
    );
}

// update v1.1
