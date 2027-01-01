import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Globe,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { GuestBackdrop, GuestFooter, GuestHeader } from './GuestChrome'
import { canonicalPublicUrl } from '../utils/legacyPublicHost'

const LegacySiteMoved = () => {
  const destination = canonicalPublicUrl(window.location)
  const reduceMotion = useReducedMotion()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    document.title = 'WoSPIS has moved'
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          void registration.unregister()
        })
      })
      .catch(() => undefined)
  }, [])

  const copyDestination = async () => {
    try {
      await navigator.clipboard.writeText(destination)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard access may be unavailable in restricted contexts.
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-slate-50 font-sans text-slate-900 selection:bg-indigo-200 selection:text-indigo-900">
      <GuestBackdrop />
      <GuestHeader />

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-10 sm:px-8">
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full overflow-hidden rounded-[2rem] border border-slate-800 bg-slate-950 p-6 text-white shadow-2xl shadow-slate-900/25 sm:p-10"
        >
          {/* Architectural Dot Grid + Ambient Glows */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage: 'radial-gradient(rgba(148,163,184,0.4) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-indigo-600/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left: Notice & Primary Action */}
            <div className="min-w-0 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-indigo-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-indigo-300">
                  <Globe className="h-3.5 w-3.5 text-indigo-300" />
                  Address Updated
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  Official Domain
                </span>
              </div>

              <h1 className="mt-4 max-w-xl text-3xl font-black tracking-tight text-white sm:text-4xl lg:leading-tight">
                WoSPIS now opens at{' '}
                <span className="bg-gradient-to-r from-blue-300 via-indigo-200 to-white bg-clip-text text-transparent">
                  fcu-wospis.com
                </span>
              </h1>

              <p className="mt-4 max-w-xl text-sm font-medium leading-relaxed text-slate-300 sm:text-base">
                This Render address no longer hosts the portal. Use the button below to continue on
                the current site. Bookmarks and home-screen shortcuts should use the new address.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href={destination}
                  className="group inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg shadow-indigo-950/30 transition hover:bg-indigo-400"
                >
                  Continue to WoSPIS
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </a>

                <button
                  type="button"
                  onClick={() => void copyDestination()}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3.5 text-xs font-extrabold uppercase tracking-wider transition ${
                    copied
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-300" />
                      Copied URL
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy URL
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right: Frosted Destination & Update Checklist */}
            <div className="lg:col-span-5">
              <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                    New Portal Destination
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    Active
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-900/80 px-4 py-3">
                  <p className="break-all font-mono text-xs font-bold leading-relaxed text-indigo-200 sm:text-sm">
                    {destination}
                  </p>
                </div>

                <div className="space-y-2.5 border-t border-white/10 pt-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30">
                      <Bookmark className="h-4 w-4" />
                    </span>
                    <div className="text-xs">
                      <p className="font-extrabold text-white">Update your bookmarks</p>
                      <p className="mt-0.5 font-medium text-slate-400">
                        Save <span className="font-mono text-slate-200">fcu-wospis.com</span> for
                        future sign-ins.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
                      <Smartphone className="h-4 w-4" />
                    </span>
                    <div className="text-xs">
                      <p className="font-extrabold text-white">Refresh home-screen shortcuts</p>
                      <p className="mt-0.5 font-medium text-slate-400">
                        Remove the old installed shortcut and re-add it from the new domain.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>
      </main>

      <GuestFooter />
    </div>
  )
}

export default LegacySiteMoved