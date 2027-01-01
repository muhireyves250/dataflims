import { useEffect, useLayoutEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { NavigationContext } from './navigation.js'
import InstallPrompt from './components/InstallPrompt.jsx'
import Home from './pages/Home.jsx'
import Genres from './pages/Genres.jsx'
import Saved from './pages/Saved.jsx'
import About from './pages/About.jsx'
import Login, { LoginModal } from './pages/Login.jsx'
import Register, { RegisterModal } from './pages/Register.jsx'
import ForgotPassword, { ForgotModal } from './pages/ForgotPassword.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import Movie from './pages/Movie.jsx'
import Play from './pages/Play.jsx'
import Subscribe, { SubscribeModal } from './pages/Subscribe.jsx'
import NotOpenYet, { NotOpenYetModal } from './pages/NotOpenYet.jsx'
import { useAuth } from './AuthContext.jsx'
import AdminLogin from './pages/admin/AdminLogin.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import AdminMovies from './pages/admin/AdminMovies.jsx'
import AdminParts from './pages/admin/AdminParts.jsx'
import AdminUsers from './pages/admin/AdminUsers.jsx'
import AdminSettings from './pages/admin/AdminSettings.jsx'
import AdminPayments from './pages/admin/AdminPayments.jsx'
import AdminTranslators from './pages/admin/AdminTranslators.jsx'

// Going back returns to where the visitor was on that page.
function useScrollMemory(location) {
  const navigationType = useNavigationType()
  const positions = useRef(new Map())
  const key = useRef(location.key)

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    const save = () => positions.current.set(key.current, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [])

  useLayoutEffect(() => {
    key.current = location.key
    const saved = positions.current.get(location.key)
    if (navigationType === 'POP' && saved !== undefined) window.scrollTo(0, saved)
  }, [location.key, navigationType])
}

export default function App() {
  // Sign-in and register links carry the page they were opened from; that page stays rendered underneath the window.
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const background = location.state?.background
  useScrollMemory(location)
  // Without a database there are no accounts, so those pages say so instead of showing a form.
  const { staticMode } = useAuth().config
  const account = (page) => (staticMode ? <NotOpenYet /> : page)
  const accountWindow = (page) => (staticMode ? <NotOpenYetModal /> : page)

  // Google sign-in failed and sent the visitor back with ?auth_error=…: reopen the sign-in window over that page.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const authError = params.get('auth_error')
    if (!authError || background) return
    params.delete('auth_error')
    const search = params.toString() ? `?${params}` : ''
    navigate('/login', { replace: true, state: { background: { pathname: location.pathname, search }, authError } })
  }, [location.pathname, location.search, background, navigate])

  return (
    <NavigationContext.Provider value={navigationType}>
    <Routes location={background || location}>
      <Route path="/" element={<Home />} />
      <Route path="/genres" element={<Genres />} />
      <Route path="/saved" element={<Saved />} />
      <Route path="/about" element={<About />} />
      <Route path="/login" element={account(<Login />)} />
      <Route path="/register" element={account(<Register />)} />
      <Route path="/forgot-password" element={account(<ForgotPassword />)} />
      <Route path="/reset-password" element={account(<ResetPassword />)} />
      <Route path="/subscribe" element={account(<Subscribe />)} />
      <Route path="/movies/:id" element={<Movie />} />
      <Route path="/movies/:id/play" element={<Play />} />
      <Route path="/admin/login" element={account(<AdminLogin />)} />
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/admin/movies" element={<AdminMovies />} />
      <Route path="/admin/parts/:movieId" element={<AdminParts />} />
      <Route path="/admin/users" element={<AdminUsers />} />
      <Route path="/admin/settings" element={<AdminSettings />} />
      <Route path="/admin/payments" element={<AdminPayments />} />
      <Route path="/admin/translators" element={<AdminTranslators />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    {background && (
      <Routes>
        <Route path="/login" element={accountWindow(<LoginModal />)} />
        <Route path="/register" element={accountWindow(<RegisterModal />)} />
        <Route path="/forgot-password" element={accountWindow(<ForgotModal />)} />
        <Route path="/subscribe" element={accountWindow(<SubscribeModal />)} />
      </Routes>
    )}
    <InstallPrompt />
    </NavigationContext.Provider>
  )
}
