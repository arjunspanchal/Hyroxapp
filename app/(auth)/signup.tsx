import { Redirect } from 'expo-router';

// Signup is now handled by the OTP flow in login.tsx
// Supabase signInWithOtp auto-creates accounts for new emails
export default function SignupRedirect() {
  return <Redirect href="/(auth)/login" />;
}
