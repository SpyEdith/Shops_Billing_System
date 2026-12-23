import { usePathname, useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Colors } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppAlert } from "@/components/app-alert";

const navigationItems = [
  { label: "Dashboard", path: "/dashboard", icon: "▦" },
  { label: "Workspace", path: "/explore", icon: "⌂" },
  { label: "Billing", path: "/billing", icon: "▤" },
  { label: "Products", path: "/products", icon: "□" },
  { label: "Customers", path: "/customers", icon: "♙" },
  { label: "Sales History", path: "/sales", icon: "↗" },
  { label: "Reports", path: "/reports", icon: "▥" },
  { label: "Staff Members", path: "/staff", icon: "♧", adminOnly: true },
] as const;

const AppShellContext = createContext(false);

export function useAppShell() {
  return useContext(AppShellContext);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();
  const { mode, toggleMode } = useThemeMode();
  const { showAlert } = useAppAlert();
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [role, setRole] = useState("staff");
  const [sidebarWidth] = useState(() => new Animated.Value(248));
  const [drawerProgress] = useState(() => new Animated.Value(0));
  const [routeProgress] = useState(() => new Animated.Value(0));
  const prefersReducedMotion =
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    Animated.timing(sidebarWidth, {
      toValue: collapsed ? 82 : 248,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [collapsed, sidebarWidth]);

  useEffect(() => {
    routeProgress.setValue(prefersReducedMotion ? 1 : 0);
    if (prefersReducedMotion) return;

    const animation = Animated.timing(routeProgress, {
      toValue: 1,
      duration: 220,
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [pathname, prefersReducedMotion, routeProgress]);

  useEffect(() => {
    if (Platform.OS === "web") {
      setRole(localStorage.getItem("user_role") || "staff");
      return;
    }

    SecureStore.getItemAsync("user_role")
      .then((storedRole) => setRole(storedRole || "staff"))
      .catch((error) => console.error("Unable to load the account role:", error));
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      if (Platform.OS === "web") {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user_role");
      } else {
        await Promise.all([
          SecureStore.deleteItemAsync("access_token"),
          SecureStore.deleteItemAsync("user_role"),
        ]);
      }
      router.replace("/");
    } catch (error) {
      console.error("Unable to sign out:", error);
      showAlert("Sign out failed", "Unable to sign out. Please try again.");
    }
  }, [router, showAlert]);

  const visibleItems = navigationItems.filter(
    (item) => !("adminOnly" in item) || role === "admin"
  );

  const openDrawer = () => {
    if (drawerOpen) return;
    drawerProgress.stopAnimation();
    drawerProgress.setValue(prefersReducedMotion ? 1 : 0);
    setDrawerOpen(true);
    if (!prefersReducedMotion) {
      requestAnimationFrame(() => {
        Animated.timing(drawerProgress, {
          toValue: 1,
          duration: 220,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      });
    }
  };

  const closeDrawer = () => {
    if (!drawerOpen) return;
    drawerProgress.stopAnimation();
    if (prefersReducedMotion) {
      drawerProgress.setValue(0);
      setDrawerOpen(false);
      return;
    }

    Animated.timing(drawerProgress, {
      toValue: 0,
      duration: 160,
      useNativeDriver: Platform.OS !== "web",
    }).start(({ finished }) => {
      if (finished) setDrawerOpen(false);
    });
  };

  const navigate = (path: (typeof navigationItems)[number]["path"]) => {
    closeDrawer();
    if (path !== pathname) {
      router.push(path);
    }
  };

  const renderNavigation = (isCollapsed = false) => (
    <ScrollView
      style={styles.navigationScroll}
      contentContainerStyle={styles.navigationContent}
      showsVerticalScrollIndicator={false}
    >
      {!isCollapsed && <Text style={styles.sectionLabel}>WORKSPACE</Text>}
      {visibleItems.map((item) => {
        const active = pathname === item.path;
        return (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={item.label}
            key={item.path}
            onPress={() => navigate(item.path)}
            style={[
              styles.navigationItem,
              active && styles.navigationItemActive,
              isCollapsed && styles.navigationItemCollapsed,
            ]}
          >
            <Text
              style={[
                styles.navigationIcon,
                active && styles.navigationTextActive,
              ]}
            >
              {item.icon}
            </Text>
            {!isCollapsed && (
              <Text
                numberOfLines={1}
                style={[
                  styles.navigationText,
                  active && styles.navigationTextActive,
                ]}
              >
                {item.label}
              </Text>
            )}
            {active && <View style={styles.activeMarker} />}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const renderSidebar = (isCollapsed = false, mobile = false) => (
    <View style={[styles.sidebar, mobile && styles.mobileSidebar]}>
      <View
        style={[
          styles.brandRow,
          isCollapsed && styles.collapsedBrandRow,
        ]}
      >
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkText}>S</Text>
        </View>
        {!isCollapsed && (
          <View style={styles.brandCopy}>
            <Text numberOfLines={1} style={styles.brandName}>ShopBilling</Text>
            <Text numberOfLines={1} style={styles.brandCaption}>BUSINESS WORKSPACE</Text>
          </View>
        )}
        {mobile && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close navigation"
            onPress={closeDrawer}
            style={styles.closeButton}
          >
            <Text style={styles.closeButtonText}>×</Text>
          </Pressable>
        )}
      </View>
      {renderNavigation(isCollapsed)}
      <View style={styles.sidebarFooter}>
        {!isCollapsed && (
          <>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarText}>
                {role === "admin" ? "A" : "S"}
              </Text>
            </View>
            <View style={styles.profileCopy}>
              <Text numberOfLines={1} style={styles.profileName}>
                {mobile
                  ? role === "admin" ? "Admin" : "Staff"
                  : role === "admin" ? "Admin" : "Staff"}
              </Text>
              <Text numberOfLines={1} style={styles.profileRole}>{role}</Text>
            </View>
          </>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          onPress={() => void handleLogout()}
          style={[styles.logoutButton, isCollapsed && styles.logoutButtonCollapsed]}
        >
          <Text style={styles.logoutIcon}>↪</Text>
          {!isCollapsed && (
            <Text numberOfLines={1} style={styles.logoutText}>
              Sign out
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <AppShellContext.Provider value>
      <View style={styles.root}>
        {isDesktop && (
          <Animated.View style={[styles.desktopSidebar, { width: sidebarWidth }]}>
            <View style={styles.desktopBrand}>
              {renderSidebar(collapsed)}
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onPress={() => setCollapsed((value) => !value)}
              style={styles.collapseButton}
            >
              <Text style={styles.collapseButtonText}>
                {collapsed ? "›" : "‹"}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        <View style={styles.main}>
          <View style={styles.topBar}>
            {!isDesktop && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Open navigation"
                onPress={openDrawer}
                style={styles.menuButton}
              >
                <Text style={styles.menuButtonText}>☰</Text>
              </TouchableOpacity>
            )}
            <View style={styles.topBarBrand}>
              {!isDesktop && (
                <View style={styles.smallBrandMark}>
                  <Text style={styles.smallBrandMarkText}>S</Text>
                </View>
              )}
              <View style={styles.workspaceCopy}>
                <Text numberOfLines={1} style={styles.workspaceTitle}>
                  {isDesktop ? "Shop Billing System" : "Shop"}
                </Text>
                {isDesktop && (
                  <Text numberOfLines={1} style={styles.workspaceSubtitle}>
                    Business workspace
                  </Text>
                )}
              </View>
            </View>
            <View style={styles.topBarActions}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
                onPress={toggleMode}
                style={styles.themeButton}
              >
                <Text style={styles.themeButtonIcon}>
                  {mode === "dark" ? "☀" : "☾"}
                </Text>
                {isDesktop && (
                  <Text style={styles.themeButtonText}>
                    {mode === "dark" ? "Light" : "Dark"}
                  </Text>
                )}
              </TouchableOpacity>
              {isDesktop && (
                <View style={styles.topBarProfile}>
                  <View style={styles.topBarAvatar}>
                    <Text style={styles.topBarAvatarText}>
                      {role === "admin" ? "A" : "S"}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.topBarProfileName}>
                      {role === "admin" ? "Administrator" : "Staff account"}
                    </Text>
                    <Text style={styles.topBarProfileRole}>{role}</Text>
                  </View>
                </View>
              )}
              {!isDesktop && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Sign out"
                  onPress={() => void handleLogout()}
                  style={styles.mobileLogout}
                >
                  <Text style={styles.mobileLogoutText}>↪</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
          <Animated.View
            style={[
              styles.routeContent,
              {
                opacity: routeProgress,
                transform: [
                  {
                    translateY: routeProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {children}
          </Animated.View>
        </View>

        {!isDesktop && drawerOpen && (
          <View style={styles.drawerLayer}>
            <Animated.View
              style={[styles.drawerBackdrop, { opacity: drawerProgress }]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close navigation"
                onPress={closeDrawer}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
            <Animated.View
              style={[
                styles.drawer,
                {
                  width: Math.min(320, width * 0.9),
                  transform: [
                    {
                      translateX: drawerProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-Math.min(320, width * 0.9), 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              {renderSidebar(false, true)}
            </Animated.View>
          </View>
        )}
      </View>
    </AppShellContext.Provider>
  );
}

function createStyles(palette: (typeof Colors)[keyof typeof Colors]) {
  return StyleSheet.create({
    root: {
      flex: 1,
      flexDirection: "row",
      height: "100vh" as never,
      backgroundColor: palette.background,
      overflow: "hidden",
    },
    desktopSidebar: {
      flexShrink: 0,
      height: "100%",
      backgroundColor: palette.sidebar,
      position: "relative",
      overflow: "visible",
      zIndex: 2,
    },
    desktopBrand: {
      flex: 1,
      position: "relative",
      overflow: "hidden",
    },
    sidebar: {
      flex: 1,
      backgroundColor: palette.sidebar,
      paddingHorizontal: 15,
      paddingTop: 22,
      paddingBottom: 16,
    },
    mobileSidebar: {
      width: "100%",
      maxWidth: "100%",
    },
    brandRow: {
      minHeight: 52,
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      paddingHorizontal: 5,
      marginBottom: 25,
    },
    collapsedBrandRow: {
      justifyContent: "center",
      marginBottom: 42,
    },
    brandMark: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: palette.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    brandMarkText: {
      color: "#ffffff",
      fontSize: 28,
      fontWeight: "900",
    },
    brandCopy: {
      flex: 1,
      minWidth: 0,
    },
    brandName: {
      color: palette.sidebarText,
      fontSize: 20,
      fontWeight: "800",
    },
    brandCaption: {
      color: palette.sidebarMuted,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1,
      marginTop: 4,
    },
    navigationScroll: {
      flex: 1,
      minHeight: 0,
    },
    navigationContent: {
      paddingBottom: 12,
    },
    sectionLabel: {
      color: palette.sidebarMuted,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 1.2,
      paddingHorizontal: 10,
      marginBottom: 11,
    },
    navigationItem: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 12,
      borderRadius: 11,
      marginBottom: 5,
      position: "relative",
    },
    navigationItemCollapsed: {
      justifyContent: "center",
      paddingHorizontal: 0,
    },
    navigationItemActive: {
      backgroundColor: palette.sidebarActive,
    },
    navigationIcon: {
      width: 22,
      textAlign: "center",
      color: palette.sidebarMuted,
      fontSize: 24,
    },
    navigationText: {
      flex: 1,
      color: palette.sidebarMuted,
      fontSize: 17,
      fontWeight: "600",
    },
    navigationTextActive: {
      color: palette.sidebarText,
      fontWeight: "800",
    },
    activeMarker: {
      position: "absolute",
      right: 0,
      width: 3,
      height: 22,
      borderRadius: 3,
      backgroundColor: palette.primary,
    },
    sidebarFooter: {
      minHeight: 52,
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      borderTopWidth: 1,
      borderTopColor: palette.border,
      paddingTop: 14,
      marginTop: 10,
    },
    profileAvatar: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: palette.sidebarActive,
      alignItems: "center",
      justifyContent: "center",
    },
    profileAvatarText: {
      color: palette.sidebarText,
      fontWeight: "800",
    },
    profileCopy: {
      flex: 1,
      minWidth: 0,
    },
    profileName: {
      color: palette.sidebarText,
      fontSize: 13,
      fontWeight: "700",
    },
    profileRole: {
      color: palette.sidebarMuted,
      fontSize: 12,
      marginTop: 3,
      textTransform: "capitalize",
    },
    logoutButton: {
      width: 80,
      height: 36,
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      borderRadius: 10,
      backgroundColor: palette.dangerSoft,
    },
    logoutButtonCollapsed: {
      width: 42,
      height: 42,
      alignSelf: "center",
    },
    logoutIcon: {
      color: palette.danger,
      fontSize: 18,
    },
    logoutText: {
      color: palette.danger,
      fontSize: 12,
      fontWeight: "700",
    },
    collapseButton: {
      position: "absolute",
      right: -16,
      top: 31,
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.sidebarActive,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 3,
    },
    collapseButtonText: {
      color: "#ffffff",
      fontSize: 26,
      lineHeight: 30,
    },
    main: {
      flex: 1,
      minWidth: 0,
      backgroundColor: palette.background,
    },
    topBar: {
      minHeight: 72,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 14,
      paddingHorizontal: 24,
      borderBottomWidth: 1,
      borderBottomColor: palette.border,
      backgroundColor: palette.surface,
    },
    topBarBrand: {
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      flex: 1,
      minWidth: 0,
    },
    workspaceCopy: {
      flex: 1,
      minWidth: 0,
    },
    smallBrandMark: {
      width: 34,
      height: 34,
      borderRadius: 11,
      backgroundColor: palette.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    smallBrandMarkText: {
      color: "#ffffff",
      fontWeight: "900",
      fontSize: 22,
    },
    workspaceTitle: {
      color: palette.text,
      fontSize: 18,
      fontWeight: "800",
    },
    workspaceSubtitle: {
      color: palette.muted,
      fontSize: 13,
      marginTop: 3,
    },
    topBarActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 15,
    },
    themeButton: {
      minHeight: 38,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
    },
    themeButtonIcon: {
      color: palette.primary,
      fontSize: 21,
    },
    themeButtonText: {
      color: palette.textSecondary,
      fontSize: 15,
      fontWeight: "700",
    },
    topBarProfile: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      borderLeftWidth: 1,
      borderLeftColor: palette.border,
      paddingLeft: 15,
    },
    topBarAvatar: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: palette.primarySoft,
      alignItems: "center",
      justifyContent: "center",
    },
    topBarAvatarText: {
      color: palette.primary,
      fontWeight: "800",
    },
    topBarProfileName: {
      color: palette.text,
      fontSize: 13,
      fontWeight: "700",
    },
    topBarProfileRole: {
      color: palette.muted,
      fontSize: 12,
      marginTop: 3,
      textTransform: "capitalize",
    },
    routeContent: {
      flex: 1,
      minHeight: 0,
      overflow: "hidden",
    },
    menuButton: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10,
      backgroundColor: palette.surfaceAlt,
    },
    menuButtonText: {
      color: palette.text,
      fontSize: 22,
    },
    mobileLogout: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10,
      backgroundColor: palette.dangerSoft,
    },
    mobileLogoutText: {
      color: palette.danger,
      fontSize: 20,
      fontWeight: "700",
    },
    drawerLayer: {
      ...StyleSheet.absoluteFill,
      flexDirection: "row",
      zIndex: 20,
      elevation: 20,
    },
    drawerBackdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(27, 18, 13, 0.58)",
    },
    drawer: {
      height: "100%",
      backgroundColor: palette.sidebar,
      elevation: 12,
    },
    closeButton: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 9,
      backgroundColor: palette.sidebarActive,
    },
    closeButtonText: {
      color: palette.sidebarText,
      fontSize: 29,
      lineHeight: 31,
    },
  });
}
