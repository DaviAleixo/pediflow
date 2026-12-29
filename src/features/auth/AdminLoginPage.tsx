import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Tabs,
  useToast,
} from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { checkIsPlatformAdmin } from '@/features/superadmin/services/superadminService'
import {
  sendPasswordResetEmail,
  signInWithEmail,
  signUpWithEmail,
} from '@/services/auth/authService'

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.'),
})

const signupSchema = loginSchema.extend({
  fullName: z.string().trim().min(3, 'Informe seu nome completo.'),
})

const forgotSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
})

type LoginValues = z.infer<typeof loginSchema>
type SignupValues = z.infer<typeof signupSchema>
type ForgotValues = z.infer<typeof forgotSchema>

export function AdminLoginPage() {
  const { session, activeClinic, isPlatformAdmin, loading } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [showSignupPassword, setShowSignupPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [signupNotice, setSignupNotice] = useState<string | null>(null)
  const [resetSentNotice, setResetSentNotice] = useState<string | null>(null)

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  })

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
  })

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
  })

  if (session && !loading) {
    if (isPlatformAdmin) {
      return <Navigate to="/superadmin" replace />
    }
    return <Navigate to={activeClinic ? '/admin' : '/admin/onboarding'} replace />
  }

  async function handleLogin(values: LoginValues) {
    setErrorMsg(null)
    try {
      await signInWithEmail(values.email, values.password)
      const isGlobalAdmin = await checkIsPlatformAdmin()
      showToast({ title: 'Acesso autorizado', variant: 'success' })
      navigate(isGlobalAdmin ? '/superadmin' : '/admin', { replace: true })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'E-mail ou senha inválidos.')
    }
  }

  async function handleSignup(values: SignupValues) {
    setErrorMsg(null)
    setSignupNotice(null)
    try {
      const data = await signUpWithEmail(values.email, values.password, values.fullName)
      if (data.session) {
        showToast({ title: 'Conta criada com sucesso', variant: 'success' })
        navigate('/admin/onboarding', { replace: true })
      } else {
        setSignupNotice(
          'Conta criada! Verifique seu e-mail para confirmar o cadastro antes de entrar.',
        )
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível criar a conta.')
    }
  }

  async function handleForgot(values: ForgotValues) {
    setErrorMsg(null)
    setResetSentNotice(null)
    try {
      await sendPasswordResetEmail(values.email)
      setResetSentNotice(
        'Se houver uma conta cadastrada com este e-mail, enviamos um link para redefinir sua senha.',
      )
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível enviar o e-mail de recuperação.',
      )
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-bg-main via-bg-main to-bg-secondary/60 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center -my-3">
          <img
            src="/logo.png"
            alt="PediFlow"
            className="h-44 w-auto max-w-[380px] object-contain"
          />
        </div>

        <Card elevated className="overflow-hidden">
          <CardHeader className="space-y-4 bg-surface-muted/40">
            {mode !== 'forgot' && (
              <Tabs
                fullWidth
                activeId={mode}
                onChange={(id) => {
                  setMode(id as 'login' | 'signup')
                  setErrorMsg(null)
                  setSignupNotice(null)
                  setResetSentNotice(null)
                }}
                items={[
                  { id: 'login', label: 'Entrar' },
                  { id: 'signup', label: 'Criar conta' },
                ]}
              />
            )}
            <div className="space-y-1">
              <CardTitle>
                {mode === 'login'
                  ? 'Acesse sua clínica'
                  : mode === 'signup'
                    ? 'Cadastre sua conta no PediFlow'
                    : 'Recuperar senha'}
              </CardTitle>
              <CardDescription>
                {mode === 'login'
                  ? 'Entre com seu e-mail e senha administrativos.'
                  : mode === 'signup'
                    ? 'Após criar sua conta, você configurará os dados da sua clínica.'
                    : 'Informe o e-mail cadastrado para receber o link de redefinição.'}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 pt-6">
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
            {signupNotice && <Alert variant="success">{signupNotice}</Alert>}
            {resetSentNotice && <Alert variant="success">{resetSentNotice}</Alert>}

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4" noValidate>
                <Input
                  label="E-mail"
                  type="email"
                  placeholder="seu@email.com"
                  autoComplete="email"
                  leftIcon={<Mail className="h-4 w-4" />}
                  error={loginForm.formState.errors.email?.message}
                  {...loginForm.register('email')}
                />
                <div className="space-y-1.5">
                  <Input
                    label="Senha"
                    type={showLoginPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    leftIcon={<Lock className="h-4 w-4" />}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Ocultar senha' : 'Ver senha'}
                        className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-main cursor-pointer"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    }
                    error={loginForm.formState.errors.password?.message}
                    {...loginForm.register('password')}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot')
                        setErrorMsg(null)
                        setResetSentNotice(null)
                      }}
                      className="text-xs font-medium text-primary-dark hover:underline cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  fullWidth
                  size="lg"
                  className="mt-2"
                  isLoading={loginForm.formState.isSubmitting}
                >
                  Entrar no painel
                </Button>
              </form>
            ) : mode === 'forgot' ? (
              <form onSubmit={forgotForm.handleSubmit(handleForgot)} className="space-y-4" noValidate>
                <Input
                  label="E-mail"
                  type="email"
                  placeholder="seu@email.com"
                  autoComplete="email"
                  leftIcon={<Mail className="h-4 w-4" />}
                  error={forgotForm.formState.errors.email?.message}
                  {...forgotForm.register('email')}
                />
                <Button
                  type="submit"
                  fullWidth
                  size="lg"
                  isLoading={forgotForm.formState.isSubmitting}
                >
                  Enviar link de recuperação
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  fullWidth
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => {
                    setMode('login')
                    setErrorMsg(null)
                    setResetSentNotice(null)
                  }}
                >
                  Voltar para o login
                </Button>
              </form>
            ) : (
              <form
                onSubmit={signupForm.handleSubmit(handleSignup)}
                className="space-y-4"
                noValidate
              >
                <Input
                  label="Nome completo"
                  placeholder="Ex.: Dra. Caroline Ribeiro"
                  leftIcon={<User className="h-4 w-4" />}
                  error={signupForm.formState.errors.fullName?.message}
                  {...signupForm.register('fullName')}
                />
                <Input
                  label="E-mail"
                  type="email"
                  placeholder="seu@email.com"
                  autoComplete="email"
                  leftIcon={<Mail className="h-4 w-4" />}
                  error={signupForm.formState.errors.email?.message}
                  {...signupForm.register('email')}
                />
                <Input
                  label="Senha"
                  type={showSignupPassword ? 'text' : 'password'}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete="new-password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword((prev) => !prev)}
                      aria-label={showSignupPassword ? 'Ocultar senha' : 'Ver senha'}
                      className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-main cursor-pointer"
                    >
                      {showSignupPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  }
                  error={signupForm.formState.errors.password?.message}
                  {...signupForm.register('password')}
                />
                <Button
                  type="submit"
                  fullWidth
                  size="lg"
                  className="mt-2"
                  isLoading={signupForm.formState.isSubmitting}
                >
                  Criar conta
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="flex items-center justify-center gap-1.5 text-xs text-text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-primary-dark" aria-hidden="true" />
          Ambiente protegido com autenticação e isolamento por clínica
        </p>
      </div>
    </div>
  )
}
