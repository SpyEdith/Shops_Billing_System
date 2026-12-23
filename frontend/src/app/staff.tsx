import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { API_URL } from "../constants/api";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppAlert } from "@/components/app-alert";

type StaffMember = {
  user_id: number;
  username: string;
  role: string;
  is_active: boolean;
  created_at?: string;
};

export default function StaffScreen() {
  const { mode } = useThemeMode();
  const { showAlert, confirm } = useAppAlert();
  const showMessage = showAlert;
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionUserId, setActionUserId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const getToken = useCallback(async () => {
    if (Platform.OS === "web") {
      return localStorage.getItem("access_token");
    }
    return SecureStore.getItemAsync("access_token");
  }, []);

  const loadMembers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const token = await getToken();
      if (!token) {
        router.replace("/");
        return;
      }

      const response = await fetch(`${API_URL}/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (response.status === 401) {
        router.replace("/");
        return;
      }
      if (!response.ok) {
        throw new Error(data.detail || "Unable to load staff members.");
      }
      setMembers(Array.isArray(data) ? data : []);
    } catch (loadError) {
      const message =
        loadError instanceof Error
          ? loadError.message
          : "Unable to connect to the server.";
      setError(message);
      console.error("Load staff members error:", loadError);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    let active = true;
    const loadRole = async () => {
      try {
        const storedRole =
          Platform.OS === "web"
            ? localStorage.getItem("user_role")
            : await SecureStore.getItemAsync("user_role");
        if (!active) return;
        setRole(storedRole || "");
        if (storedRole !== "admin") {
          router.replace("/dashboard");
          return;
        }
        await loadMembers();
      } catch (roleError) {
        console.error("Unable to verify staff access:", roleError);
        if (active) {
          setError("Unable to verify your account permissions.");
          setLoading(false);
        }
      }
    };
    void loadRole();
    return () => {
      active = false;
    };
  }, [loadMembers]);

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? members.filter((member) => member.username.toLowerCase().includes(query))
      : members;
  }, [members, search]);

  const createMember = async () => {
    if (!username.trim() || !password) {
      showMessage("Missing information", "Enter a username and password.");
      return;
    }
    if (saving) return;

    try {
      setSaving(true);
      setError("");
      const response = await fetch(`${API_URL}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to create the staff account.");
      }

      setUsername("");
      setPassword("");
      setNotice(`Staff account “${data.username}” was created.`);
      await loadMembers();
    } catch (createError) {
      const message =
        createError instanceof Error
          ? createError.message
          : "Unable to create the staff account.";
      setError(message);
      console.error("Create staff account error:", createError);
    } finally {
      setSaving(false);
    }
  };

  const updateMemberStatus = async (member: StaffMember) => {
    const action = member.is_active ? "deactivate" : "reactivate";
    const actionLabel = action === "deactivate" ? "Deactivate" : "Reactivate";
    const confirmed = await confirm(
      `${actionLabel} account`,
      `Update access for ${member.username}?`,
      actionLabel,
      action === "deactivate",
    );
    if (confirmed) {
      await performStatusUpdate(member, action);
    }
  };

  const performStatusUpdate = async (
    member: StaffMember,
    action: "deactivate" | "reactivate"
  ) => {
    try {
      setActionUserId(member.user_id);
      setError("");
      const token = await getToken();
      if (!token) {
        router.replace("/");
        return;
      }

      const response = await fetch(
        `${API_URL}/users/${member.user_id}/${action}`,
        {
          method: "PUT",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || `Unable to ${action} this account.`);
      }

      setNotice(`${member.username} was ${action}d.`);
      await loadMembers();
    } catch (statusError) {
      const message =
        statusError instanceof Error
          ? statusError.message
          : `Unable to ${action} this account.`;
      setError(message);
      console.error("Update staff status error:", statusError);
    } finally {
      setActionUserId(null);
    }
  };

  if (role !== "admin") {
    return (
      <View style={[styles.page, styles.centered]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.pageHeader}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>TEAM ACCESS</Text>
          <Text style={styles.title}>Staff Members</Text>
          <Text style={styles.subtitle}>
            Create staff accounts and manage access to your shop.
          </Text>
        </View>
        <View style={styles.headerCount}>
          <Text style={styles.headerCountValue}>{members.length}</Text>
          <Text style={styles.headerCountLabel}>accounts</Text>
        </View>
      </View>

      {notice !== "" && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{notice}</Text>
          <TouchableOpacity onPress={() => setNotice("")}>
            <Text style={styles.noticeClose}>×</Text>
          </TouchableOpacity>
        </View>
      )}
      {error !== "" && (
        <View style={styles.error}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <View style={styles.mainGrid}>
        <View style={styles.formCard}>
          <View style={styles.cardHeading}>
            <View style={styles.iconBox}>
              <Text style={styles.iconText}>＋</Text>
            </View>
            <View style={styles.headingCopy}>
              <Text style={styles.cardTitle}>Add a staff account</Text>
              <Text style={styles.cardSubtitle}>
                New accounts are created with the staff role.
              </Text>
            </View>
          </View>

          <Text style={styles.label}>USERNAME</Text>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            placeholder="Choose a username"
            placeholderTextColor={palette.muted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.label}>TEMPORARY PASSWORD</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Set an initial password"
            placeholderTextColor={palette.muted}
            secureTextEntry
            autoComplete="new-password"
          />
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.primaryButton, saving && styles.disabledButton]}
            onPress={() => void createMember()}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Create staff account</Text>
            )}
          </TouchableOpacity>
          <Text style={styles.securityNote}>
            Passwords are sent directly to the existing registration API and are
            never displayed in the staff list.
          </Text>
        </View>

        <View style={styles.listCard}>
          <View style={styles.listHeader}>
            <View style={styles.headingCopy}>
              <Text style={styles.cardTitle}>Team directory</Text>
              <Text style={styles.cardSubtitle}>
                Activate or suspend account access.
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => void loadMembers()}
              style={styles.refreshButton}
            >
              <Text style={styles.refreshText}>↻</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search by username"
            placeholderTextColor={palette.muted}
          />

          {loading ? (
            <ActivityIndicator
              size="large"
              color={palette.primary}
              style={styles.loading}
            />
          ) : filteredMembers.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No team members found</Text>
              <Text style={styles.cardSubtitle}>
                {search ? "Try another username." : "Create the first staff account."}
              </Text>
            </View>
          ) : (
            <View style={styles.memberList}>
              {filteredMembers.map((member) => (
                <View key={member.user_id} style={styles.memberRow}>
                  <View style={styles.memberAvatar}>
                    <Text style={styles.memberAvatarText}>
                      {member.username.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.memberCopy}>
                    <Text style={styles.memberName}>{member.username}</Text>
                    <Text style={styles.memberRole}>
                      {member.role} · ID {member.user_id}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      member.is_active ? styles.activeBadge : styles.inactiveBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        member.is_active ? styles.activeText : styles.inactiveText,
                      ]}
                    >
                      {member.is_active ? "Active" : "Inactive"}
                    </Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => void updateMemberStatus(member)}
                    disabled={actionUserId === member.user_id}
                    style={[
                      styles.statusButton,
                      member.is_active ? styles.deactivateButton : styles.reactivateButton,
                    ]}
                  >
                    {actionUserId === member.user_id ? (
                      <ActivityIndicator size="small" color={palette.primary} />
                    ) : (
                      <Text
                        style={[
                          styles.statusButtonText,
                          member.is_active
                            ? styles.deactivateText
                            : styles.reactivateText,
                        ]}
                      >
                        {member.is_active ? "Deactivate" : "Reactivate"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function createStyles(palette: AppTheme) {
  return StyleSheet.create({
    page: {
      flex: 1,
      backgroundColor: palette.background,
    },
    centered: {
      alignItems: "center",
      justifyContent: "center",
    },
    content: {
      width: "100%",
      maxWidth: 1500,
      alignSelf: "center",
      padding: 28,
      paddingBottom: 48,
    },
    pageHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 18,
      flexWrap: "wrap",
      marginBottom: 24,
    },
    heading: {
      flex: 1,
      minWidth: 220,
    },
    eyebrow: {
      color: palette.primary,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 1.4,
      marginBottom: 7,
    },
    title: {
      color: palette.text,
      fontSize: 36,
      fontWeight: "800",
    },
    subtitle: {
      color: palette.muted,
      fontSize: 17,
      lineHeight: 24,
      marginTop: 6,
    },
    headerCount: {
      minWidth: 100,
      alignItems: "center",
      padding: 13,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
    },
    headerCountValue: {
      color: palette.text,
      fontSize: 25,
      fontWeight: "800",
    },
    headerCountLabel: {
      color: palette.muted,
      fontSize: 12,
      marginTop: 2,
    },
    notice: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
      backgroundColor: palette.successSoft,
    },
    noticeText: {
      flex: 1,
      color: palette.success,
      fontSize: 15,
    },
    noticeClose: {
      color: palette.success,
      fontSize: 25,
      paddingHorizontal: 5,
    },
    error: {
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
      backgroundColor: palette.dangerSoft,
    },
    errorText: {
      color: palette.danger,
      fontSize: 15,
    },
    mainGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      gap: 18,
    },
    formCard: {
      flex: 1,
      flexBasis: 290,
      minWidth: 0,
      padding: 20,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 16,
      backgroundColor: palette.surface,
    },
    listCard: {
      flex: 1.5,
      flexBasis: 420,
      minWidth: 0,
      padding: 20,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 16,
      backgroundColor: palette.surface,
    },
    cardHeading: {
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      marginBottom: 21,
    },
    iconBox: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      backgroundColor: palette.primarySoft,
    },
    iconText: {
      color: palette.primary,
      fontSize: 28,
    },
    headingCopy: {
      flex: 1,
      minWidth: 0,
    },
    cardTitle: {
      color: palette.text,
      fontSize: 19,
      fontWeight: "800",
    },
    cardSubtitle: {
      color: palette.muted,
      fontSize: 13,
      lineHeight: 20,
      marginTop: 4,
    },
    label: {
      color: palette.textSecondary,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.7,
      marginBottom: 7,
    },
    input: {
      height: 45,
      marginBottom: 15,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 9,
      backgroundColor: palette.surfaceAlt,
      color: palette.text,
      fontSize: 17,
      outlineStyle: "none" as never,
    },
    primaryButton: {
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 9,
      backgroundColor: palette.primary,
    },
    primaryButtonText: {
      color: "#ffffff",
      fontSize: 15,
      fontWeight: "800",
    },
    disabledButton: {
      opacity: 0.7,
    },
    securityNote: {
      color: palette.muted,
      fontSize: 12,
      lineHeight: 20,
      marginTop: 13,
    },
    listHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 15,
    },
    refreshButton: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 9,
      backgroundColor: palette.primarySoft,
    },
    refreshText: {
      color: palette.primary,
      fontSize: 25,
    },
    searchInput: {
      height: 42,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 9,
      backgroundColor: palette.surfaceAlt,
      color: palette.text,
      fontSize: 15,
      outlineStyle: "none" as never,
    },
    loading: {
      paddingVertical: 35,
    },
    emptyState: {
      alignItems: "center",
      paddingVertical: 35,
    },
    emptyTitle: {
      color: palette.text,
      fontSize: 17,
      fontWeight: "700",
      marginBottom: 5,
    },
    memberList: {
      marginTop: 9,
    },
    memberRow: {
      minHeight: 66,
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      borderTopWidth: 1,
      borderTopColor: palette.divider,
      paddingVertical: 11,
    },
    memberAvatar: {
      width: 37,
      height: 37,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      backgroundColor: palette.primarySoft,
    },
    memberAvatarText: {
      color: palette.primary,
      fontSize: 18,
      fontWeight: "800",
    },
    memberCopy: {
      flex: 1,
      minWidth: 0,
    },
    memberName: {
      color: palette.text,
      fontSize: 15,
      fontWeight: "800",
    },
    memberRole: {
      color: palette.muted,
      fontSize: 12,
      marginTop: 4,
      textTransform: "capitalize",
    },
    statusBadge: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 20,
    },
    activeBadge: {
      backgroundColor: palette.successSoft,
    },
    inactiveBadge: {
      backgroundColor: palette.dangerSoft,
    },
    statusText: {
      fontSize: 12,
      fontWeight: "700",
    },
    activeText: {
      color: palette.success,
    },
    inactiveText: {
      color: palette.danger,
    },
    statusButton: {
      minWidth: 88,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 9,
      paddingVertical: 8,
      borderRadius: 8,
    },
    deactivateButton: {
      backgroundColor: palette.dangerSoft,
    },
    reactivateButton: {
      backgroundColor: palette.successSoft,
    },
    statusButtonText: {
      fontSize: 12,
      fontWeight: "700",
    },
    deactivateText: {
      color: palette.danger,
    },
    reactivateText: {
      color: palette.success,
    },
  });
}
