import { isConfigured, supabase } from './lib/supabase'
import { useSession } from './hooks/useSession'
import { useOwnerAccess } from './hooks/useOwnerAccess'
import Login from './components/Login'
import Notice from './components/Notice'
import PosRegister from './components/PosRegister'

const signOut = () => supabase.auth.signOut()

function SignOutButton() {
  return (
    <button onClick={signOut} className="mt-5 rounded-lg bg-amber-500 px-4 py-2 font-bold text-stone-900">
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
      <header className="flex shrink-0 items-center justify-between bg-stone-900 px-6 py-3 text-stone-50">
        <span className="text-lg font-bold">Villamer's Pizzeria</span>
        <button onClick={signOut} className="min-h-11 rounded-lg border border-stone-600 px-4 py-2 text-sm font-medium active:bg-stone-800">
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
