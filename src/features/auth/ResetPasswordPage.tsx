import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, Lock } from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { updateUserPassword } from '@/services/auth/authService'

const resetSchema = z
  .object({
    password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.'),
    confirmPassword: z.string().min(6, 'Confirme a nova senha.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'As senhas não coincidem.',
    path: ['confirmPassword'],
  })

type ResetValues = z.infer<typeof resetSchema>

export function ResetPasswordPage() {
  const { session, loading } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [showPass, setShowPass] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
  })

  async function onSubmit(values: ResetValues) {
    setErrorMsg(null)
    try {
      await updateUserPassword(values.password)
      showToast({
        title: 'Senha atualizada com sucesso',
        description: 'Você já pode acessar seu painel.',
        variant: 'success',
      })
      navigate('/admin', { replace: true })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.')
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

        <Card elevated>
          <CardHeader>
            <CardTitle>Definir nova senha</CardTitle>
            <CardDescription>Escolha uma nova senha segura para acessar sua conta.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

            {!loading && !session ? (
              <div className="space-y-4">
                <Alert variant="warning">
                  Este link de recuperação é inválido ou expirou. Solicite um novo link na tela de
                  login.
                </Alert>
                <Link to="/admin/login" className="block">
                  <Button fullWidth>Voltar para o login</Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <Input
                  label="Nova senha"
                  type={showPass ? 'text' : 'password'}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete="new-password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPass((p) => !p)}
                      aria-label={showPass ? 'Ocultar senha' : 'Ver senha'}
                      className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-main cursor-pointer"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                  error={errors.password?.message}
                  {...register('password')}
                />

                <Input
                  label="Confirmar nova senha"
                  type={showConfirm ? 'text' : 'password'}
                  placeholder="Repita a nova senha"
                  autoComplete="new-password"
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowConfirm((p) => !p)}
                      aria-label={showConfirm ? 'Ocultar senha' : 'Ver senha'}
                      className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-main cursor-pointer"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />

                <Button type="submit" fullWidth size="lg" isLoading={isSubmitting}>
                  Salvar nova senha
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
