import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { API_URL } from "../constants/api";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";

export default function LoginScreen() {
  const { width } = useWindowDimensions();
  const { mode, toggleMode } = useThemeMode();
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [entranceProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const prefersReducedMotion =
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      entranceProgress.setValue(1);
      return;
    }

    const animation = Animated.timing(entranceProgress, {
      toValue: 1,
      duration: 420,
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [entranceProgress]);

  const handleLogin = async () => {
    if (loading) return;
    if (!username.trim() || !password) {
      setError("Enter your username and password to continue.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      const response = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.detail || "Unable to sign in. Check your credentials.");
        return;
      }

      if (Platform.OS === "web") {
        localStorage.setItem("access_token", data.access_token);
        localStorage.setItem("user_role", data.role);
      } else {
        await SecureStore.setItemAsync("access_token", data.access_token);
        await SecureStore.setItemAsync("user_role", data.role);
      }

      router.replace(data.role === "staff" ? "/billing" : "/dashboard");
    } catch (loginError) {
      console.error("Login error:", loginError);
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const isWide = width >= 820;
  const entranceStyle = {
    opacity: entranceProgress,
    transform: [
      {
        translateY: entranceProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
    ],
  };

  return (
    <Animated.View style={[styles.screen, entranceStyle]}>
      {isWide && (
        <View style={styles.brandPanel}>
          <View style={styles.brandTop}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>S</Text>
            </View>
            <View>
              <Text style={styles.brandName}>ShopBilling</Text>
              <Text style={styles.brandCaption}>BUSINESS WORKSPACE</Text>
            </View>
          </View>

          <View style={styles.brandMessage}>
            <Text style={styles.eyebrow}>SMARTER STORE MANAGEMENT</Text>
            <Text style={styles.brandHeadline}>
              Your business,{`\n`}beautifully in balance.
            </Text>
            <Text style={styles.brandDescription}>
              Manage sales, inventory, and customer relationships in one
              secure workspace.
            </Text>
            <View style={styles.featureList}>
              {[
                "Fast, accurate billing",
                "Live inventory visibility",
                "Clear business reporting",
              ].map((feature) => (
                <View key={feature} style={styles.featureRow}>
                  <Text style={styles.featureCheck}>✓</Text>
                  <Text style={styles.featureText}>{feature}</Text>
                </View>
              ))}
            </View>
          </View>
          <Text style={styles.brandFooter}>Built for the way you do business.</Text>
        </View>
      )}

      <View style={styles.formPanel}>
        <View style={[styles.formTop, !isWide && styles.formTopCompact]}>
          {!isWide && (
            <View style={styles.compactBrand}>
              <View style={styles.brandMark}>
                <Text style={styles.brandMarkText}>S</Text>
              </View>
              <Text style={styles.brandName}>ShopBilling</Text>
            </View>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
            style={styles.themeButton}
            onPress={toggleMode}
          >
            <Text style={styles.themeButtonText}>
              {mode === "dark" ? "☀ Light" : "☾ Dark"}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formContent}>
          <View style={styles.formHeading}>
            <Text style={styles.eyebrow}>WELCOME BACK</Text>
            <Text style={styles.title}>Sign in to your account</Text>
            <Text style={styles.subtitle}>
              Use your ShopBilling username and password.
            </Text>
          </View>

          {error !== "" && (
            <View accessibilityRole="alert" style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>USERNAME</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your username"
              placeholderTextColor={palette.muted}
              value={username}
              onChangeText={(value) => {
                setUsername(value);
                if (error) setError("");
              }}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              returnKeyType="next"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={styles.passwordInput}>
              <TextInput
                style={styles.passwordField}
                placeholder="Enter your password"
                placeholderTextColor={palette.muted}
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (error) setError("");
                }}
                secureTextEntry={!showPassword}
                autoComplete="current-password"
                returnKeyType="go"
                onSubmitEditing={() => void handleLogin()}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                onPress={() => setShowPassword((value) => !value)}
                style={styles.passwordToggle}
              >
                <Text style={styles.passwordToggleText}>
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.85}
            style={[styles.submitButton, loading && styles.submitDisabled]}
            onPress={() => void handleLogin()}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.submitButtonText}>Sign in</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.securityNote}>
            Your account is protected with secure sign-in.
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

function createStyles(palette: AppTheme) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      minHeight: "100vh" as never,
      flexDirection: "row",
      backgroundColor: palette.background,
    },
    brandPanel: {
      width: "43%",
      minWidth: 360,
      justifyContent: "space-between",
      paddingHorizontal: 48,
      paddingVertical: 42,
      backgroundColor: palette.sidebar,
    },
    brandTop: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    brandMark: {
      width: 43,
      height: 43,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: palette.primary,
    },
    brandMarkText: {
      color: "#ffffff",
      fontSize: 30,
      fontWeight: "900",
    },
    brandName: {
      color: palette.sidebarText,
      fontSize: 21,
      fontWeight: "800",
    },
    brandCaption: {
      color: palette.sidebarMuted,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1.2,
      marginTop: 4,
    },
    brandMessage: {
      maxWidth: 480,
      marginVertical: 42,
    },
    eyebrow: {
      color: palette.primary,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 1.4,
      marginBottom: 10,
    },
    brandHeadline: {
      color: palette.sidebarText,
      fontSize: 53,
      lineHeight: 63,
      fontWeight: "800",
      letterSpacing: -1,
    },
    brandDescription: {
      color: palette.sidebarMuted,
      fontSize: 19,
      lineHeight: 30,
      marginTop: 16,
      maxWidth: 420,
    },
    featureList: {
      gap: 14,
      marginTop: 30,
    },
    featureRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
    },
    featureCheck: {
      width: 22,
      height: 22,
      borderRadius: 11,
      overflow: "hidden",
      textAlign: "center",
      textAlignVertical: "center",
      color: palette.primary,
      backgroundColor: palette.primarySoft,
      fontSize: 17,
      fontWeight: "800",
    },
    featureText: {
      color: palette.sidebarText,
      fontSize: 17,
      fontWeight: "600",
    },
    brandFooter: {
      color: palette.sidebarMuted,
      fontSize: 13,
    },
    formPanel: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: 34,
      paddingVertical: 24,
      backgroundColor: palette.background,
    },
    formTop: {
      minHeight: 45,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 12,
    },
    formTopCompact: {
      justifyContent: "space-between",
    },
    compactBrand: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
    },
    themeButton: {
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
    },
    themeButtonText: {
      color: palette.textSecondary,
      fontSize: 15,
      fontWeight: "700",
    },
    formContent: {
      width: "100%",
      maxWidth: 440,
      alignSelf: "center",
      marginVertical: "auto",
      paddingVertical: 40,
    },
    formHeading: {
      marginBottom: 30,
    },
    title: {
      color: palette.text,
      fontSize: 38,
      lineHeight: 48,
      fontWeight: "800",
      letterSpacing: -0.5,
    },
    subtitle: {
      color: palette.muted,
      fontSize: 18,
      lineHeight: 27,
      marginTop: 8,
    },
    errorBanner: {
      padding: 12,
      marginBottom: 18,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.danger,
      backgroundColor: palette.dangerSoft,
    },
    errorText: {
      color: palette.danger,
      fontSize: 17,
      lineHeight: 24,
    },
    field: {
      marginBottom: 19,
    },
    label: {
      color: palette.textSecondary,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.9,
      marginBottom: 8,
    },
    input: {
      height: 50,
      paddingHorizontal: 14,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: palette.border,
      color: palette.text,
      backgroundColor: palette.surface,
      fontSize: 18,
      outlineStyle: "none" as never,
    },
    passwordInput: {
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 11,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
    },
    passwordField: {
      flex: 1,
      minWidth: 0,
      height: 48,
      paddingHorizontal: 14,
      color: palette.text,
      fontSize: 18,
      outlineStyle: "none" as never,
    },
    passwordToggle: {
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    passwordToggleText: {
      color: palette.primary,
      fontSize: 15,
      fontWeight: "700",
    },
    submitButton: {
      height: 50,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 11,
      marginTop: 8,
      backgroundColor: palette.primary,
      ...(Platform.OS === "web"
        ? { boxShadow: "0px 8px 18px rgba(200, 75, 0, 0.22)" }
        : { elevation: 3 }),
    },
    submitDisabled: {
      opacity: 0.7,
    },
    submitButtonText: {
      color: "#ffffff",
      fontSize: 18,
      fontWeight: "800",
    },
    securityNote: {
      color: palette.muted,
      fontSize: 13,
      textAlign: "center",
      marginTop: 19,
    },
  });
}
