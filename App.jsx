import { useState, useEffect, createContext, useContext } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { ADMIN_EMAIL, setToastHandler } from './lib/utils'
import AuthPage from './components/auth/AuthPage'
import AdminDashboard from './components/admin/AdminDashboard'
import TeacherDashboard from './components/teacher/TeacherDashboard'
import StudentDashboard from './components/student/StudentDashboard'
import Toast from './components/shared/Toast'

// ── Global Auth Context ────────────────────────────────────────────────────
export const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center">
      <div className="text-center animate-fade-in">
        <div className="text-5xl mb-4">📚</div>
        <h1 className="font-display text-2xl text-navy font-bold">EduProf</h1>
        <div className="mt-4 flex gap-1.5 justify-center">
          {[0, 150, 300].map(d => (
            <div key={d} className="w-2 h-2 bg-amber-400 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
          ))}
        </div>
      </div>
    </div>
  )
}

function PendingValidation({ onSignOut }) {
  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="card max-w-md w-full text-center animate-slide-up">
        <div className="text-5xl mb-4">⏳</div>
        <h2 className="font-display text-2xl font-bold text-navy mb-2">Compte en attente</h2>
        <p className="text-navy/60 mb-6">
          Ton compte a bien été créé. L'administratrice doit valider ton accès avant que tu puisses te connecter. Tu seras notifié(e) par email.
        </p>
        <button onClick={onSignOut} className="btn-secondary w-full">Se déconnecter</button>
      </div>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notifications, setNotifications] = useState([])
  const [toast, setToast] = useState(null)

  // Register toast handler globally
  useEffect(() => {
    setToastHandler((msg, type) => {
      setToast({ msg, type, id: Date.now() })
      setTimeout(() => setToast(null), 3500)
    })
  }, [])

  // Load profile
  const loadProfile = async (uid) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).single()
    setProfile(data)
    return data
  }

  // Load unread notifications count
  const loadNotifications = async (uid) => {
    const { data } = await supabase.from('notifications')
      .select('*').eq('user_id', uid).eq('is_read', false)
    setNotifications(data || [])
  }

  // Auth state listener
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const u = session?.user ?? null
      setUser(u)
      if (u) {
        Promise.all([loadProfile(u.id), loadNotifications(u.id)]).finally(() => setLoading(false))
      } else {
        setLoading(false)
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null
      setUser(u)
      if (u) {
        loadProfile(u.id).then(() => loadNotifications(u.id))
      } else {
        setProfile(null)
        setNotifications([])
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  // Real-time notifications
  useEffect(() => {
    if (!user) return
    const channel = supabase.channel('notifications')
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'notifications',
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        setNotifications(prev => [payload.new, ...prev])
      }).subscribe()
    return () => supabase.removeChannel(channel)
  }, [user])

  const signOut = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
  }

  const markNotificationsRead = async () => {
    if (!user) return
    await supabase.from('notifications').update({ is_read: true })
      .eq('user_id', user.id).eq('is_read', false)
    setNotifications([])
  }

  const refreshProfile = () => user && loadProfile(user.id)

  if (loading) return <LoadingScreen />

  const ctx = {
    user, profile, notifications, refreshProfile,
    markNotificationsRead, signOut, loadNotifications: () => user && loadNotifications(user.id)
  }

  return (
    <AuthContext.Provider value={ctx}>
      {toast && <Toast message={toast.msg} type={toast.type} />}
      <Routes>
        <Route path="/auth" element={
          !user ? <AuthPage /> : <Navigate to="/" replace />
        } />
        <Route path="/*" element={
          !user
            ? <Navigate to="/auth" replace />
            : !profile
              ? <LoadingScreen />
              : !profile.is_validated && profile.role !== 'admin'
                ? <PendingValidation onSignOut={signOut} />
                : profile.role === 'admin'
                  ? <AdminDashboard />
                  : profile.role === 'teacher'
                    ? <TeacherDashboard />
                    : <StudentDashboard />
        } />
      </Routes>
    </AuthContext.Provider>
  )
}
