import type { Metadata } from 'next'
import { Inter, Lilita_One } from 'next/font/google'
import './globals.css'
import Navbar from '../components/Navbar'
import { AppProvider } from './context/Appcontext'
import ThemeProvider from '../components/ThemeProvider'
import { AnalyticsProvider } from '@/context/AnalyticsContext'
import { AuthProvider } from '../context/AuthProvider'

const inter = Inter({ subsets: ['latin'] })
const lilita = Lilita_One({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-lilita'
})

export const metadata: Metadata = {
  title: 'L.U.N.E Analysis',
  description: 'Get all data needed for any team from any region',
}

import SmoothScroll from '../components/SmoothScroll'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} ${lilita.variable}`}>
        <AppProvider>
          <AuthProvider>
            <ThemeProvider>
              <AnalyticsProvider>
                <SmoothScroll>
                  {/* Main background with gradients */}
                  <div className="min-h-screen relative">
                    {/* Central radial glow */}
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-transparent to-transparent pointer-events-none"></div>

                    {/* Subtle particles / noise */}
                    <div className="absolute inset-0 bg-[url('/noise.svg')] opacity-5 pointer-events-none"></div>

                    <Navbar />

                    <main className="relative p-4 md:p-8 w-full max-w-[98%] xl:max-w-[1700px] 2xl:max-w-[1850px] mx-auto z-10">
                      {children}
                    </main>

                    {/* Optional footer */}
                    <footer className="relative border-t border-gray-800/50 mt-16 py-6 text-center text-gray-500 text-sm">
                      <p>© {new Date().getFullYear()} L.U.N.E Analysis. All rights reserved.</p>
                    </footer>
                  </div>
                </SmoothScroll>
              </AnalyticsProvider>
            </ThemeProvider>
          </AuthProvider>
        </AppProvider>
      </body>
    </html>
  )
}

// update v1.1
