import { useNavigate } from 'react-router'
import { AuthLayout } from '../../components/AuthLayout'
import { NewPasswordForm } from '../../components/NewPasswordForm'

/** Reached from the reset email, inside the gate, so two-factor is asked for first. */
export function ResetPassword() {
  const navigate = useNavigate()
  return (
    <AuthLayout title="Choose a new password">
      <NewPasswordForm onSaved={() => navigate('/', { replace: true })} />
    </AuthLayout>
  )
}
