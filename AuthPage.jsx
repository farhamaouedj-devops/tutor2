import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { ADMIN_EMAIL, generateTeacherCode, toast } from '../../lib/utils'
import { Eye, EyeOff, BookOpen, GraduationCap, Shield } from 'lucide-react'

export default function AuthPage() {
  const [mode, setMode] = useState('login') // login | register
  const [role, setRole] = useState('student') // student | teacher
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const [form, setForm] = useState({
    email: '', password: '', fullName: '', teacherCode: ''
  })

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: form.email.trim().toLowerCase(),
      password: form.password
    })
    if (error) toast(error.message === 'Invalid login credentials' ? 'Email ou mot de passe incorrect' : error.message, 'error')
    setLoading(false)
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    if (!form.fullName.trim()) return toast('Le nom complet est requis', 'error')
    if (form.password.length < 6) return toast('Le mot de passe doit faire au moins 6 caractères', 'error')

    const isAdmin = form.email.trim().toLowerCase() === ADMIN_EMAIL
    setLoading(true)

    try {
      // Check teacher code for students
      let teacherId = null
      if (role === 'student') {
        if (!form.teacherCode.trim()) {
          setLoading(false)
          return toast('Le code de la prof est requis', 'error')
        }
        const { data: teacher } = await supabase.from('profiles')
          .select('id').eq('teacher_code', form.teacherCode.trim().toUpperCase()).single()
        if (!teacher) {
          setLoading(false)
          return toast('Code prof invalide. Vérifie avec ta professeure.', 'error')
        }
        teacherId = teacher.id
      }

      // Create auth user
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: form.email.trim().toLowerCase(),
        password: form.password
      })
      if (authErr) throw authErr

      const uid = authData.user?.id
      if (!uid) throw new Error('Erreur lors de la création du compte')

      // Create profile
      const teacherCode = role === 'teacher' ? generateTeacherCode() : null
      const { error: profileErr } = await supabase.from('profiles').insert({
        id: uid,
        email: form.email.trim().toLowerCase(),
        full_name: form.fullName.trim(),
        role: isAdmin ? 'admin' : role,
        is_validated: isAdmin || role === 'teacher', // teachers auto-validated; admin auto-validated
        teacher_id: teacherId,
        teacher_code: teacherCode
      })
      if (profileErr) throw profileErr

      // Notify admin if new student (admin validates)
      if (!isAdmin && role === 'student') {
        await supabase.from('notifications').insert({
          user_id: (await supabase.from('profiles').select('id').eq('email', ADMIN_EMAIL).single()).data?.id,
          type: 'new_student',
          related_id: uid,
          message: `Nouvel élève à valider : ${form.fullName.trim()}`
        }).then(() => {})
      }

      if (role === 'teacher') {
        toast(`Compte créé ! Ton code prof : ${teacherCode}`, 'success')
      } else if (isAdmin) {
        toast('Compte administrateur créé !', 'success')
      } else {
        toast('Compte créé ! En attente de validation.', 'info')
      }
    } catch (err) {
      toast(err.message || 'Erreur lors de l\'inscription', 'error')
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-amber-100 rounded-full opacity-40 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-forest-100 rounded-full opacity-40 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md animate-slide-up">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">📚</div>
          <h1 className="font-display text-3xl font-bold text-navy">EduProf</h1>
          <p className="text-navy/50 mt-1 text-sm">Espace élève — professeure particulière</p>
        </div>

        <div className="card shadow-lg">
          {/* Mode toggle */}
          <div className="flex gap-1 bg-ivory rounded-xl p-1 mb-6">
            {[['login', 'Connexion'], ['register', 'Inscription']].map(([m, l]) => (
              <button key={m} onClick={() => setMode(m)}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${mode === m ? 'bg-white shadow text-navy' : 'text-navy/50 hover:text-navy'}`}>
                {l}
              </button>
            ))}
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-navy/70 mb-1.5">Email</label>
                <input className="input" type="email" placeholder="ton@email.fr" value={form.email} onChange={e => set('email', e.target.value)} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy/70 mb-1.5">Mot de passe</label>
                <div className="relative">
                  <input className="input pr-10" type={showPassword ? 'text' : 'password'} placeholder="••••••••" value={form.password} onChange={e => set('password', e.target.value)} required />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy/40 hover:text-navy/70">
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
                {loading ? 'Connexion…' : 'Se connecter'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              {/* Role selector */}
              <div>
                <label className="block text-sm font-medium text-navy/70 mb-2">Je suis…</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { r: 'student', icon: <GraduationCap size={18} />, label: 'Élève' },
                    { r: 'teacher', icon: <BookOpen size={18} />, label: 'Professeur(e)' }
                  ].map(({ r, icon, label }) => (
                    <button key={r} type="button" onClick={() => setRole(r)}
                      className={`flex items-center gap-2 p-3 rounded-xl border-2 transition-all font-medium text-sm ${role === r ? (r === 'teacher' ? 'border-forest-400 bg-forest-50 text-forest-600' : 'border-ocean-400 bg-ocean-50 text-ocean-600') : 'border-amber-100 bg-ivory text-navy/50 hover:border-amber-200'}`}>
                      {icon} {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-navy/70 mb-1.5">Nom complet</label>
                <input className="input" type="text" placeholder="Marie Dupont" value={form.fullName} onChange={e => set('fullName', e.target.value)} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy/70 mb-1.5">Email</label>
                <input className="input" type="email" placeholder="ton@email.fr" value={form.email} onChange={e => set('email', e.target.value)} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy/70 mb-1.5">Mot de passe</label>
                <div className="relative">
                  <input className="input pr-10" type={showPassword ? 'text' : 'password'} placeholder="6 caractères minimum" value={form.password} onChange={e => set('password', e.target.value)} required />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy/40">
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {role === 'student' && (
                <div className="animate-fade-in">
                  <label className="block text-sm font-medium text-navy/70 mb-1.5">Code de ta professeure</label>
                  <input className="input font-mono tracking-widest text-center text-lg uppercase" type="text" placeholder="ABC123" maxLength={6} value={form.teacherCode} onChange={e => set('teacherCode', e.target.value)} required />
                  <p className="text-xs text-navy/40 mt-1">Demande ce code à ta professeure</p>
                </div>
              )}

              {form.email.trim().toLowerCase() === ADMIN_EMAIL && (
                <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 animate-fade-in">
                  <Shield size={14} />
                  Compte administrateur détecté
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
                {loading ? 'Création…' : 'Créer mon compte'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-navy/30 mt-6">EduProf — Gratuit et sécurisé</p>
      </div>
    </div>
  )
}
