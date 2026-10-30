import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'

const FEATURES = [
  { icon: '✨', title: 'Smart Fits',   desc: 'AI picks outfits from YOUR wardrobe' },
  { icon: '👗', title: 'Your Closet',  desc: 'Upload clothes once, style forever' },
  { icon: '🎯', title: 'Occasion-ready', desc: 'Tell us the vibe, get the fit' },
  { icon: '🔒', title: 'Private',      desc: 'Your wardrobe, your data' },
]

const inputStyle = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  color: '#F9FAFB',
}

// Convert Supabase error messages to user-friendly text
const friendlyError = (err) => {
  const msg = err?.message || ''
  if (msg.includes('Invalid login credentials')) return 'Incorrect email or password.'
  if (msg.includes('Email not confirmed')) return 'Please check your email to confirm your account.'
  if (msg.includes('User already registered')) return 'This email is already registered. Try signing in.'
  if (msg.includes('Password should be')) return 'Password must be at least 6 characters.'
  return msg || 'Something went wrong 😬'
}

export default function Auth() {
  const { signInWithEmail, signUpWithEmail } = useAuth()
  const nav = useNavigate()

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })

  const isRegister = mode === 'register'
  const setField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (isRegister) {
      if (form.password.length < 6) return toast.error('Password must be at least 6 characters.')
      if (form.password !== form.confirm) return toast.error('Passwords do not match.')
    }

    setLoading(true)
    try {
      if (isRegister) {
        await signUpWithEmail(form.email.trim(), form.password)
        toast.success('Account created! Check your email to confirm, then sign in. ✦')
        setMode('login')
      } else {
        await signInWithEmail(form.email.trim(), form.password)
        toast.success('Welcome back! ✦')
        nav('/dashboard')
      }
    } catch (err) {
      toast.error(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex" style={{ background: '#0A0A0F' }}>
      {/* Left branding panel */}
      <div className="hidden lg:flex flex-col justify-between w-[480px] flex-shrink-0 relative overflow-hidden p-10"
        style={{ background: 'linear-gradient(145deg, #0D0D1A 0%, #130D24 60%, #0D1A24 100%)' }}>
        {/* Orbs */}
        <div className="absolute top-[-80px] left-[-80px] w-[400px] h-[400px] rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, #A855F7, transparent)', filter: 'blur(80px)' }} />
        <div className="absolute bottom-[-60px] right-[-60px] w-[300px] h-[300px] rounded-full opacity-15"
          style={{ background: 'radial-gradient(circle, #06B6D4, transparent)', filter: 'blur(60px)' }} />

        {/* Logo */}
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold"
              style={{ background: 'linear-gradient(135deg, #A855F7, #06B6D4)' }}>✦</div>
            <span className="font-display font-bold text-2xl text-bright">
              FitCheck<span className="gradient-text">.ai</span>
            </span>
          </div>
          <p className="text-muted text-sm mt-3 leading-relaxed">
            Your AI-powered personal stylist. <br />
            Upload your wardrobe, get outfit fits matched to your vibe.
          </p>
        </div>

        {/* Feature pills */}
        <div className="relative z-10 space-y-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 + i * 0.1, duration: 0.5 }}
              className="flex items-center gap-4 p-3 rounded-2xl"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <span className="text-2xl">{f.icon}</span>
              <div>
                <p className="text-sm font-semibold text-bright">{f.title}</p>
                <p className="text-xs text-muted">{f.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>

        <p className="relative z-10 text-xs text-muted">© 2025 FitCheck.ai — Built for the bold ✦</p>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center p-6 relative">
        {/* Mobile logo */}
        <div className="absolute top-6 left-6 flex items-center gap-2 lg:hidden">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
            style={{ background: 'linear-gradient(135deg, #A855F7, #06B6D4)' }}>✦</div>
          <span className="font-display font-bold text-lg text-bright">FitCheck<span className="gradient-text">.ai</span></span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          {/* Badge */}
          <div className="flex justify-center mb-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold"
              style={{ background: 'rgba(168,85,247,0.12)', border: '1px solid rgba(168,85,247,0.25)', color: '#C084FC' }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: '#A855F7' }} />
              Powered by Supabase Auth
            </div>
          </div>

          <h1 className="font-display font-bold text-4xl text-bright text-center mb-2">
            {isRegister ? 'Create account' : 'Sign in'}
          </h1>
          <p className="text-muted text-center text-sm mb-8">
            {isRegister
              ? 'Join FitCheck.ai and start styling smarter'
              : 'Elevate your style game with FitCheck.ai'}
          </p>

          {/* Auth card */}
          <div className="p-8 rounded-3xl"
            style={{ background: 'rgba(26,26,37,0.8)', border: '1px solid rgba(42,42,58,0.6)', backdropFilter: 'blur(20px)' }}>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <input
                  type="text"
                  placeholder="Full name"
                  value={form.name}
                  onChange={setField('name')}
                  autoComplete="name"
                  className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
                  style={inputStyle}
                />
              )}
              <input
                id="auth-email"
                type="email"
                placeholder="Email address"
                value={form.email}
                onChange={setField('email')}
                autoComplete="email"
                required
                className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
                style={inputStyle}
              />
              <input
                id="auth-password"
                type="password"
                placeholder="Password"
                value={form.password}
                onChange={setField('password')}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                minLength={6}
                className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
                style={inputStyle}
              />
              {isRegister && (
                <input
                  id="auth-confirm"
                  type="password"
                  placeholder="Confirm password"
                  value={form.confirm}
                  onChange={setField('confirm')}
                  autoComplete="new-password"
                  required
                  className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
                  style={inputStyle}
                />
              )}

              <button
                id="auth-submit"
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl font-semibold text-white transition-all duration-300 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #A855F7, #06B6D4)' }}
              >
                {loading ? (
                  <span className="flex items-center gap-2 justify-center">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Please wait…
                  </span>
                ) : isRegister ? 'Create account' : 'Sign in'}
              </button>
            </form>

            {/* Toggle login / register */}
            <p className="text-center text-sm text-muted mt-6">
              {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button
                id="auth-toggle"
                type="button"
                onClick={() => { setMode(isRegister ? 'login' : 'register'); setForm(f => ({ ...f, password: '', confirm: '' })) }}
                className="font-semibold cursor-pointer"
                style={{ color: '#C084FC' }}
              >
                {isRegister ? 'Sign in' : 'Register'}
              </button>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  )
}