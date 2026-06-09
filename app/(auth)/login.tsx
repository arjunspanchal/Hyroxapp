import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/context/AuthContext';
import { Button } from '../../src/components/Button';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';

type Step = 'email' | 'otp';

export default function LoginScreen() {
  const { sendOtp, verifyOtp } = useAuth();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const otpRefs = useRef<(TextInput | null)[]>([]);

  const handleSendOtp = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await sendOtp(trimmed);
      setStep('otp');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to send code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (value: string, index: number) => {
    if (value.length > 1) {
      // Handle paste: distribute characters across fields
      const chars = value.replace(/\D/g, '').split('').slice(0, 6);
      const newOtp = [...otp];
      chars.forEach((c, i) => {
        if (index + i < 6) newOtp[index + i] = c;
      });
      setOtp(newOtp);
      const nextIndex = Math.min(index + chars.length, 5);
      otpRefs.current[nextIndex]?.focus();
      // Auto-verify if all 6 digits filled
      if (newOtp.every((d) => d !== '')) {
        handleVerifyOtp(newOtp.join(''));
      }
      return;
    }

    const newOtp = [...otp];
    newOtp[index] = value.replace(/\D/g, '');
    setOtp(newOtp);

    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }

    // Auto-verify when all 6 digits are entered
    if (value && newOtp.every((d) => d !== '')) {
      handleVerifyOtp(newOtp.join(''));
    }
  };

  const handleOtpKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
      const newOtp = [...otp];
      newOtp[index - 1] = '';
      setOtp(newOtp);
    }
  };

  const handleVerifyOtp = async (code?: string) => {
    const token = code || otp.join('');
    if (token.length !== 6) {
      Alert.alert('Incomplete Code', 'Please enter all 6 digits.');
      return;
    }
    setLoading(true);
    try {
      await verifyOtp(email.trim().toLowerCase(), token);
      router.replace('/');
    } catch (error: any) {
      const msg = error.message?.toLowerCase() || '';
      if (msg.includes('expired') || msg.includes('invalid')) {
        Alert.alert('Invalid Code', 'The code has expired or is incorrect. Please request a new one.');
      } else {
        Alert.alert('Verification Failed', error.message);
      }
      // Clear OTP fields on error
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setOtp(['', '', '', '', '', '']);
    setLoading(true);
    try {
      await sendOtp(email.trim().toLowerCase());
      Alert.alert('Code Sent', 'A new verification code has been sent to your email.');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.accentLine} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inner}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        {/* ─── STEP 1: Email ─── */}
        {step === 'email' && (
          <View>
            <View style={styles.header}>
              <Text style={styles.brand}>ARCUS</Text>
              <Text style={styles.title}>WELCOME{'\n'}BACK</Text>
              <View style={styles.titleAccent} />
              <Text style={styles.subtitle}>
                Enter your email and we'll send you a sign-in code. No password needed.
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>EMAIL</Text>
                <TextInput
                  style={[styles.input, focusedField === 'email' && styles.inputFocused]}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="athlete@example.com"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  onSubmitEditing={handleSendOtp}
                  returnKeyType="go"
                />
              </View>

              <Button
                title="Send Code"
                onPress={handleSendOtp}
                loading={loading}
                size="lg"
                style={{ marginTop: Spacing.lg }}
              />
            </View>
          </View>
        )}

        {/* ─── STEP 2: OTP ─── */}
        {step === 'otp' && (
          <View>
            <View style={styles.header}>
              <Text style={styles.brand}>ARCUS</Text>
              <Text style={styles.title}>CHECK{'\n'}YOUR EMAIL</Text>
              <View style={styles.titleAccent} />
              <Text style={styles.subtitle}>
                We sent a 6-digit code to{' '}
                <Text style={styles.emailHighlight}>{email.trim().toLowerCase()}</Text>
              </Text>
            </View>

            {/* OTP Input Fields */}
            <View style={styles.otpRow}>
              {otp.map((digit, i) => (
                <TextInput
                  key={i}
                  ref={(ref) => { otpRefs.current[i] = ref; }}
                  style={[
                    styles.otpInput,
                    digit ? styles.otpInputFilled : null,
                  ]}
                  value={digit}
                  onChangeText={(v) => handleOtpChange(v, i)}
                  onKeyPress={({ nativeEvent }) => handleOtpKeyPress(nativeEvent.key, i)}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus={i === 0}
                  selectTextOnFocus
                />
              ))}
            </View>

            <Button
              title="Verify & Sign In"
              onPress={() => handleVerifyOtp()}
              loading={loading}
              size="lg"
              style={{ marginTop: Spacing.lg }}
            />

            <View style={styles.resendRow}>
              <Text style={styles.resendText}>Didn't get the code? </Text>
              <Text style={styles.resendLink} onPress={handleResend}>
                RESEND
              </Text>
            </View>

            <Text
              style={styles.changeEmail}
              onPress={() => {
                setStep('email');
                setOtp(['', '', '', '', '', '']);
              }}
            >
              ← USE A DIFFERENT EMAIL
            </Text>
          </View>
        )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  accentLine: { height: 3, backgroundColor: Colors.primary },
  inner: { flex: 1, paddingHorizontal: Spacing.lg, justifyContent: 'center' },

  header: { marginBottom: Spacing.xl },
  brand: {
    color: Colors.primary,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.black,
    letterSpacing: 6,
    marginBottom: Spacing.lg,
  },
  title: {
    color: Colors.text,
    fontSize: FontSize.hero,
    fontWeight: FontWeight.black,
    lineHeight: 48,
    marginBottom: Spacing.sm,
  },
  titleAccent: { width: 40, height: 3, backgroundColor: Colors.primary, marginBottom: Spacing.md },
  subtitle: { color: Colors.textSecondary, fontSize: FontSize.bodyLarge, lineHeight: 24 },
  emailHighlight: { color: Colors.primary, fontWeight: FontWeight.bold },

  form: { gap: Spacing.md },
  inputGroup: { gap: Spacing.xs },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 2,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    color: Colors.text,
    fontSize: FontSize.bodyLarge,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  inputFocused: { borderColor: Colors.primary },

  // OTP fields
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  otpInput: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 52,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: Colors.border,
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: FontWeight.black,
    textAlign: 'center',
  },
  otpInputFilled: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryMuted,
  },

  // Resend
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.lg,
  },
  resendText: { color: Colors.textSecondary, fontSize: FontSize.body },
  resendLink: {
    color: Colors.primary,
    fontSize: FontSize.body,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1,
  },
  changeEmail: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
});
