import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { signOut } from './lib/api'
import { getPortalFromLocation, resolvePortalAccess } from './lib/portal'
import { useSession } from './hooks/useSession'
import { useStaffAccess } from './hooks/useStaffAccess'
import Login from './components/Login'
import Notice from './components/Notice'
import PosRegister from './components/PosRegister'

const AdminDashboard = lazy(() => import('./components/AdminDashboard'))

function SignOutButton({ label = 'Sign out', variant = 'primary' }) {
  const cls =
    variant === 'secondary'
      ? 'min-h-11 cursor-pointer rounded-lg border border-stone-300 bg-white px-4 py-2 font-semibold text-stone-800 hover:bg-stone-50 active:bg-stone-100'
      : 'min-h-11 cursor-pointer rounded-lg bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-500 active:bg-brand-700'
  return (
    <button type="button" onClick={signOut} className={cls}>
      {label}
    </button>
  )
}

function PortalHeader({ badgeLabel, isAdmin = false }) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-brand-600 bg-ink pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] text-white shadow-sm sm:gap-3 sm:pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pb-3 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <img
          src="/brand/villamers-mark.png"
          alt=""
          className="h-8 w-8 shrink-0 drop-shadow-xs sm:h-10 sm:w-10"
        />
        <div className="min-w-0">
          <span className="block truncate text-xs font-extrabold tracking-[0.14em] text-white uppercase sm:text-base sm:tracking-[0.16em]">
            Villamer's
          </span>
          <span className="hidden truncate text-[11px] italic text-stone-300 sm:block">
            Everyone deserves the best!
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider sm:px-3 sm:text-xs ${
            isAdmin
              ? 'border border-brand-500/40 bg-brand-600/20 text-brand-100'
              : 'border border-white/15 bg-white/10 text-stone-200'
          }`}
        >
          {badgeLabel}
        </span>

        <button
          type="button"
          onClick={signOut}
          className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-medium text-stone-100 hover:bg-white/15 active:bg-white/20 sm:px-4 sm:text-sm"
        >
          {isAdmin ? 'Sign out' : 'Lock POS'}
        </button>
      </div>
    </header>
  )
}

function AuthenticatedApp({ session, portal, onNavigate }) {
  const access = useStaffAccess(session.user)
  const view = resolvePortalAccess(portal, access)

  if (view === 'checking') {
    return <Notice title="Checking access…" />
  }

  if (view === 'error') {
    return (
      <Notice
        title="Could not check access"
        action={<div className="mt-5 flex justify-center"><SignOutButton /></div>}
      >
        Check your internet connection and try again.
      </Notice>
    )
  }

  if (view === 'denied') {
    return (
      <Notice
        title="No access"
        action={<div className="mt-5 flex justify-center"><SignOutButton /></div>}
      >
        {session.user.email} is not assigned as a cashier or owner. Ask the owner to update this account.
      </Notice>
    )
  }

  if (view === 'cashier_in_admin') {
    return (
      <Notice
        title="Owner access required"
        action={
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="min-h-11 cursor-pointer rounded-lg bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-500 active:bg-brand-700"
            >
              Back to POS Register
            </button>
            <SignOutButton variant="secondary" />
          </div>
        }
      >
        Sales history and admin reports are restricted to Villamer's owners.{' '}
        {session.user.email
          ? `Signed in as cashier (${session.user.email}).`
          : 'Signed in with Cashier PIN.'}
      </Notice>
    )
  }

  if (view === 'owner_in_pos') {
    return (
      <Notice
        title="Cashier POS only"
        action={
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="min-h-11 cursor-pointer rounded-lg bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-500 active:bg-brand-700"
            >
              Open Owner Admin
            </button>
            <SignOutButton variant="secondary" />
          </div>
        }
      >
        The POS register is for cashier accounts. You are signed in as an owner ({session.user.email}).
      </Notice>
    )
  }

  if (view === 'admin') {
    return (
      <div className="flex h-dvh flex-col overflow-hidden">
        <PortalHeader badgeLabel="Owner Admin" isAdmin />
        <main className="flex-1 min-h-0 bg-brand-surface">
          <Suspense fallback={<Notice title="Loading admin…" />}>
            <AdminDashboard />
          </Suspense>
        </main>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <PortalHeader badgeLabel="Cashier" />
      <main className="flex-1 min-h-0 bg-brand-surface">
        <PosRegister />
      </main>
    </div>
  )
}

function Session({ portal, onNavigate }) {
  const { session, pinLength, serverError, reloadSession } = useSession()

  if (session === undefined) return <Notice title="Loading…" />

  if (serverError) {
    const retryAction = (
      <div className="mt-5 flex justify-center">
        <button
          type="button"
          onClick={reloadSession}
          className="min-h-11 cursor-pointer rounded-lg bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-500 active:bg-brand-700"
        >
          Try again
        </button>
      </div>
    )

    if (serverError.code === 'CONFIG_MISSING') {
      return (
        <Notice title="MySQL config required" action={retryAction}>
          On Hostinger, copy <code>api/config.example.php</code> to <code>api/config.php</code> inside <code>public_html/api/</code> and enter your MySQL database name, user, and password.
        </Notice>
      )
    }

    if (serverError.code === 'SCHEMA_MISSING') {
      return (
        <Notice title="Database setup required" action={retryAction}>
          Import <code>mysql/setup.sql</code> into your Hostinger MySQL database using phpMyAdmin, then try again.
        </Notice>
      )
    }

    return (
      <Notice title="Could not connect to server" action={retryAction}>
        {serverError.message}
      </Notice>
    )
  }

  if (!session) return <Login portal={portal} pinLength={pinLength} onNavigate={onNavigate} />
  return <AuthenticatedApp session={session} portal={portal} onNavigate={onNavigate} />
}

export default function App() {
  const [portal, setPortal] = useState(() => getPortalFromLocation())

  useEffect(() => {
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', '/admin')
      setPortal('admin')
    }
    const syncPortal = () => setPortal(getPortalFromLocation())
    window.addEventListener('popstate', syncPortal)
    window.addEventListener('hashchange', syncPortal)
    return () => {
      window.removeEventListener('popstate', syncPortal)
      window.removeEventListener('hashchange', syncPortal)
    }
  }, [])

  useEffect(() => {
    document.title = portal === 'admin' ? "Villamer's Owner Admin" : "Villamer's POS Register"
  }, [portal])

  const navigateTo = useCallback((path) => {
    if (window.location.pathname !== path || window.location.hash) {
      window.history.pushState(null, '', path)
    }
    setPortal(getPortalFromLocation())
  }, [])

  return <Session portal={portal} onNavigate={navigateTo} />
}
