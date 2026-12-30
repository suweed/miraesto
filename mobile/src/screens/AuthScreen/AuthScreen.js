import React, { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckIcon,
  CloseIcon,
  SaveDiskIcon,
} from '../../components/ActionIcons/ActionIcons';
import { formatYmdHumanEs } from '../../components/FeedFilterSheet/FeedFilterSheet';
import { loginUser, registerUser } from '../../services/feedService';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './AuthScreen.styles';

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];
const WEEKDAYS_ES = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toYmd(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function evaluatePassword(pwd) {
  const value = String(pwd || '');
  const hasLength = value.length === 8;
  const hasUpper = /[A-Z]/.test(value);
  const hasNumber = /[0-9]/.test(value);
  const hasSpecial = /[^A-Za-z0-9]/.test(value);
  const score = [hasLength, hasUpper, hasNumber, hasSpecial].filter(Boolean).length;
  const isValid = score === 4;

  let label = 'Muy débil';
  let color = '#DC2626';
  if (score === 2) {
    label = 'Regular';
    color = '#F97316';
  } else if (score === 3) {
    label = 'Casi lista';
    color = '#EAB308';
  } else if (score === 4) {
    label = 'Segura';
    color = '#16A34A';
  }

  return { hasLength, hasUpper, hasNumber, hasSpecial, score, isValid, label, color };
}

function EyeIcon({ active = false }) {
  return (
    <View style={[styles.eyeOuter, active && styles.eyeOuterActive]}>
      <View style={[styles.eyePupil, active && styles.eyePupilActive]} />
    </View>
  );
}

export default function AuthScreen({
  onAuthenticated,
  initialMode = 'login',
}) {
  const { colors } = useTheme();
  const { withLoader } = useLoading();
  const [mode, setMode] = useState(initialMode); // 'login' | 'register'

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Campos de inicio de sesión
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Campos de registro: username, email, contraseña y cumpleaños
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regBirthdate, setRegBirthdate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);

  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();
  const [calYear, setCalYear] = useState(currentYear - 20);
  const [calMonth, setCalMonth] = useState(0);

  const [errorMsg, setErrorMsg] = useState(null);

  const loginPasswordCheck = useMemo(
    () => evaluatePassword(loginPassword),
    [loginPassword]
  );

  const passwordCheck = useMemo(
    () => evaluatePassword(regPassword),
    [regPassword]
  );

  const birthYears = useMemo(() => {
    const list = [];
    for (let y = currentYear; y >= 1920; y -= 1) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Lunes = 0
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [calYear, calMonth]);

  const openBirthCalendar = () => {
    Keyboard.dismiss();
    if (/^\d{4}-\d{2}-\d{2}$/.test(regBirthdate)) {
      const [y, m] = regBirthdate.split('-').map(Number);
      setCalYear(y);
      setCalMonth(m - 1);
    }
    setShowYearPicker(false);
    setCalendarOpen(true);
  };

  const handleSelectDay = (day) => {
    const ymd = toYmd(calYear, calMonth, day);
    setRegBirthdate(ymd);
    setErrorMsg(null);
    setCalendarOpen(false);
  };

  const handleLogin = async () => {
    setErrorMsg(null);
    if (!identifier.trim()) {
      setErrorMsg('Ingresa tu username o correo.');
      return;
    }
    if (!loginPasswordCheck.isValid) {
      setErrorMsg(
        'La contraseña debe tener exactamente 8 caracteres, 1 mayúscula, 1 número y 1 carácter especial.'
      );
      return;
    }
    try {
      const res = await withLoader('Iniciando sesión...', () =>
        loginUser({
          identifier,
          password: loginPassword,
        })
      );
      Keyboard.dismiss();
      if (onAuthenticated) onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo iniciar sesión.');
    }
  };

  const handleRegister = async () => {
    setErrorMsg(null);
    if (!passwordCheck.isValid) {
      setErrorMsg(
        'La contraseña debe tener exactamente 8 caracteres, 1 mayúscula, 1 número y 1 carácter especial.'
      );
      return;
    }
    if (!regBirthdate) {
      setErrorMsg('Selecciona tu fecha de nacimiento en el calendario.');
      return;
    }
    try {
      const res = await withLoader('Creando cuenta...', () =>
        registerUser({
          username: regUsername,
          email: regEmail,
          password: regPassword,
          birthdate: regBirthdate,
        })
      );
      Keyboard.dismiss();
      if (onAuthenticated) onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo crear la cuenta.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
      <View style={styles.modeSwitchRow}>
        <Pressable
          onPress={() => {
            setErrorMsg(null);
            setMode('login');
          }}
          style={[
            styles.modeTabBtn,
            mode === 'login' && styles.modeTabBtnActive,
          ]}
        >
          <Text
            style={[
              styles.modeTabText,
              mode === 'login' && styles.modeTabTextActive,
            ]}
          >
            Iniciar sesión
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setErrorMsg(null);
            setMode('register');
          }}
          style={[
            styles.modeTabBtn,
            mode === 'register' && styles.modeTabBtnActive,
          ]}
        >
          <Text
            style={[
              styles.modeTabText,
              mode === 'register' && styles.modeTabTextActive,
            ]}
          >
            Crear cuenta
          </Text>
        </Pressable>
      </View>

      {mode === 'login' ? (
        <View
          style={[
            styles.formCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Acceder a tu cuenta
          </Text>
          <Text style={[styles.cardSub, { color: colors.textMuted }]}>
            Inicia sesión para ver tus listas privadas, aceptar invitaciones y
            compartir links con amigos.
          </Text>

          <Text style={styles.fieldLabel}>Usuario o correo</Text>
          <TextInput
            style={styles.textInput}
            value={identifier}
            onChangeText={(txt) => {
              setErrorMsg(null);
              setIdentifier(txt);
            }}
            placeholder="usuario o correo@ejemplo.com"
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.fieldLabel}>Contraseña</Text>
          <View style={styles.passwordInputRow}>
            <TextInput
              style={styles.passwordInput}
              value={loginPassword}
              onChangeText={(txt) => {
                setErrorMsg(null);
                setLoginPassword(txt);
              }}
              placeholder="••••••"
              placeholderTextColor="#9CA3AF"
              secureTextEntry={!showLoginPassword}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={8}
              onSubmitEditing={handleLogin}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mantener presionado para ver contraseña"
              onPressIn={() => setShowLoginPassword(true)}
              onPressOut={() => setShowLoginPassword(false)}
              style={styles.eyeToggleBtn}
            >
              <EyeIcon active={showLoginPassword} />
            </Pressable>
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <View style={styles.actionsRow}>
            <View />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Iniciar sesión"
              onPress={handleLogin}
              style={({ pressed }) => [
                styles.submitIconBtn,
                { backgroundColor: colors.accent },
                pressed && styles.btnPressed,
              ]}
            >
              <CheckIcon color={colors.accentText || '#FFFFFF'} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.formCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Nuevo usuario
          </Text>
          <Text style={[styles.cardSub, { color: colors.textMuted }]}>
            Crea tu cuenta para administrar tus listas, invitar amigos y
            colaborar en listas compartidas.
          </Text>

          <Text style={styles.fieldLabel}>Username</Text>
          <TextInput
            style={styles.textInput}
            value={regUsername}
            onChangeText={(txt) => {
              setErrorMsg(null);
              setRegUsername(txt);
            }}
            placeholder="ej. suweed"
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.fieldLabel}>Email</Text>
          <TextInput
            style={styles.textInput}
            value={regEmail}
            onChangeText={(txt) => {
              setErrorMsg(null);
              setRegEmail(txt);
            }}
            placeholder="correo@ejemplo.com"
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />

          <Text style={styles.fieldLabel}>Contraseña (4 a 8 caracteres)</Text>
          <View style={styles.passwordInputRow}>
            <TextInput
              style={styles.passwordInput}
              value={regPassword}
              onChangeText={(txt) => {
                setErrorMsg(null);
                setRegPassword(txt);
              }}
              placeholder="Ej. Mira123!"
              placeholderTextColor="#9CA3AF"
              secureTextEntry={!showRegPassword}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={8}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mantener presionado para ver contraseña"
              onPressIn={() => setShowRegPassword(true)}
              onPressOut={() => setShowRegPassword(false)}
              style={styles.eyeToggleBtn}
            >
              <EyeIcon active={showRegPassword} />
            </Pressable>
          </View>

          {/* Barra de severidad de contraseña */}
          <View style={styles.strengthWrap}>
            <View style={styles.strengthBarsRow}>
              {[1, 2, 3, 4].map((step) => (
                <View
                  key={step}
                  style={[
                    styles.strengthSegment,
                    regPassword.length > 0 &&
                      passwordCheck.score >= step && {
                        backgroundColor: passwordCheck.color,
                      },
                  ]}
                />
              ))}
            </View>
            {regPassword.length > 0 && (
              <Text
                style={[
                  styles.strengthLabel,
                  { color: passwordCheck.color },
                ]}
              >
                {passwordCheck.label}
              </Text>
            )}
            <View style={styles.rulesList}>
              <Text
                style={[
                  styles.ruleItem,
                  passwordCheck.hasLength && styles.ruleItemOk,
                ]}
              >
                {passwordCheck.hasLength ? '✓' : '•'} Exactamente 8 caracteres
              </Text>
              <Text
                style={[
                  styles.ruleItem,
                  passwordCheck.hasUpper && styles.ruleItemOk,
                ]}
              >
                {passwordCheck.hasUpper ? '✓' : '•'} Mínimo 1 mayúscula
              </Text>
              <Text
                style={[
                  styles.ruleItem,
                  passwordCheck.hasNumber && styles.ruleItemOk,
                ]}
              >
                {passwordCheck.hasNumber ? '✓' : '•'} Mínimo 1 número
              </Text>
              <Text
                style={[
                  styles.ruleItem,
                  passwordCheck.hasSpecial && styles.ruleItemOk,
                ]}
              >
                {passwordCheck.hasSpecial ? '✓' : '•'} Mínimo 1 carácter especial
              </Text>
            </View>
          </View>

          <Text style={styles.fieldLabel}>Fecha de nacimiento</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Seleccionar fecha de nacimiento"
            onPress={openBirthCalendar}
            style={({ pressed }) => [
              styles.dateFieldBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text
              style={[
                styles.dateFieldText,
                !regBirthdate && styles.dateFieldPlaceholder,
              ]}
            >
              {regBirthdate
                ? `${formatYmdHumanEs(regBirthdate)} (${regBirthdate})`
                : 'Seleccionar fecha en el calendario'}
            </Text>
          </Pressable>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <View style={styles.actionsRow}>
            <View />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Registrar cuenta"
              onPress={handleRegister}
              style={({ pressed }) => [
                styles.submitIconBtn,
                { backgroundColor: colors.accent },
                pressed && styles.btnPressed,
              ]}
            >
              <SaveDiskIcon color={colors.accentText || '#FFFFFF'} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Modal calendario para elegir fecha de nacimiento */}
      <Modal
        visible={calendarOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <View style={styles.calModalRoot}>
          <Pressable
            style={styles.calOutsideDismiss}
            onPress={() => setCalendarOpen(false)}
          />
          <View style={styles.calSheet}>
            <View style={styles.calHandleBar} />
            <View style={styles.calHeaderRow}>
              <Text style={styles.calTitle}>Fecha de nacimiento</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar calendario"
                onPress={() => setCalendarOpen(false)}
                style={styles.calCloseBtn}
              >
                <CloseIcon color="#374151" />
              </Pressable>
            </View>

            <View style={styles.calNavRow}>
              <Pressable
                onPress={() => {
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => Math.max(1920, y - 1));
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                style={styles.calNavBtn}
              >
                <Text style={styles.calNavText}>‹</Text>
              </Pressable>

              <Pressable
                onPress={() => setShowYearPicker((prev) => !prev)}
                style={styles.calMonthYearBtn}
              >
                <Text style={styles.calMonthYearText}>
                  {MONTH_NAMES_ES[calMonth]} {calYear} ▾
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const nextY = calMonth === 11 ? calYear + 1 : calYear;
                  const nextM = calMonth === 11 ? 0 : calMonth + 1;
                  if (
                    nextY < currentYear ||
                    (nextY === currentYear && nextM <= today.getMonth())
                  ) {
                    setCalYear(nextY);
                    setCalMonth(nextM);
                  }
                }}
                style={styles.calNavBtn}
              >
                <Text style={styles.calNavText}>›</Text>
              </Pressable>
            </View>

            {showYearPicker ? (
              <ScrollView
                style={styles.yearScroll}
                contentContainerStyle={styles.yearGrid}
                showsVerticalScrollIndicator={false}
              >
                {birthYears.map((yr) => (
                  <Pressable
                    key={yr}
                    onPress={() => {
                      setCalYear(yr);
                      setShowYearPicker(false);
                    }}
                    style={[
                      styles.yearPill,
                      yr === calYear && styles.yearPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.yearPillText,
                        yr === calYear && styles.yearPillTextActive,
                      ]}
                    >
                      {yr}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <>
                <View style={styles.weekdaysRow}>
                  {WEEKDAYS_ES.map((w) => (
                    <Text key={w} style={styles.weekdayText}>
                      {w}
                    </Text>
                  ))}
                </View>

                <View style={styles.daysGrid}>
                  {calendarDays.map((day, idx) => {
                    if (!day) {
                      return <View key={`empty-${idx}`} style={styles.dayCell} />;
                    }
                    const ymd = toYmd(calYear, calMonth, day);
                    const cellDate = new Date(calYear, calMonth, day);
                    const isFuture = cellDate > today;
                    const isSelected = regBirthdate === ymd;

                    return (
                      <Pressable
                        key={ymd}
                        disabled={isFuture}
                        onPress={() => handleSelectDay(day)}
                        style={[
                          styles.dayCell,
                          isSelected && styles.dayCellSelected,
                          isFuture && styles.dayCellDisabled,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            isSelected && styles.dayTextSelected,
                            isFuture && styles.dayTextDisabled,
                          ]}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
