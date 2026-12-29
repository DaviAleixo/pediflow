import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from '@/app/routes'
import { ToastProvider } from '@/components/ui'
import { AuthProvider } from '@/features/auth/AuthContext'

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  )
}
