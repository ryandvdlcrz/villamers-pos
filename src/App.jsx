import { isConfigured, supabase } from './lib/supabase'
import { useSession } from './hooks/useSession'
import { useOwnerAccess } from './hooks/useOwnerAccess'
import Login from './components/Login'
import Notice from './components/Notice'
import PosRegister from './components/PosRegister'

const signOut = () => supabase.auth.signOut()

function SignOutButton() {
  return (
    <button
      onClick={signOut}
      className="mt-5 min-h-11 cursor-pointer rounded-lg bg-amber-500 px-4 py-2 font-bold text-stone-900 hover:bg-amber-400 active:bg-amber-600"
    >
      Sign out
    </button>
  )
}

function Register({ session }) {
  const access = useOwnerAccess(session.user.id)

  if (access === 'checking') return <Notice title="Checking access…" />
  if (access === 'error') {
    return (
      <Notice title="Could not check access" action={<SignOutButton />}>
        Check your internet connection and try again.
      </Notice>
    )
  }
  if (access === 'denied') {
    return (
      <Notice title="No access" action={<SignOutButton />}>
        {session.user.email} is not set up for this register. Ask the person who installed it to add this email.
      </Notice>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-3 bg-stone-900 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] text-stone-50 sm:pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pb-3 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
        <span className="truncate text-base font-bold sm:text-lg">Villamer's Pizzeria</span>
        <button
          onClick={signOut}
          className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-stone-600 px-4 py-2 text-sm font-medium hover:bg-stone-800 active:bg-stone-800"
        >
          Sign out
        </button>
      </header>
      <main className="flex-1 min-h-0">
        <PosRegister />
      </main>
    </div>
  )
}

function Session() {
  const session = useSession()
  if (session === undefined) return <Notice title="Loading…" />
  if (!session) return <Login />
  return <Register session={session} />
}

export default function App() {
  if (!isConfigured) {
    return (
      <Notice title="Supabase is not connected">
        Copy <code>.env.example</code> to <code>.env</code>, fill in your Supabase URL and key, then restart the dev server.
      </Notice>
    )
  }
  return <Session />
}
