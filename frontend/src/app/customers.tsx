
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ActivityIndicator, ScrollView,
  TextInput, TouchableOpacity, Platform, useWindowDimensions,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { router, useFocusEffect } from "expo-router";
import { API_URL } from "../constants/api";
import { useAppShell } from "@/components/app-shell";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppAlert } from "@/components/app-alert";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/dashboard", icon: "▦" },
  { label: "Billing", path: "/billing", icon: "▤" },
  { label: "Products", path: "/products", icon: "□" },
  { label: "Customers", path: "/customers", icon: "♙" },
  { label: "Sales History", path: "/sales", icon: "↗" },
  { label: "Reports", path: "/reports", icon: "▥" },
];

type Customer = {
  customer_id: number;
  customer_name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  state?: string | null;
  state_code?: string | null;
};

type Sale = {
  sale_id: number;
  total_amount: number;
  payment_method: string;
  sale_date?: string | null;
};

export default function Customers() {
  const { mode } = useThemeMode();
  const { showAlert, confirm } = useAppAlert();
  const showMessage = showAlert;
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const inAppShell = useAppShell();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inactiveCustomers, setInactiveCustomers] = useState<Customer[]>([]);
  const [salesHistory, setSalesHistory] = useState<Sale[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [salesHistoryLoading, setSalesHistoryLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateName, setStateName] = useState("");
  const [stateCode, setStateCode] = useState("");

  const getToken = async () => {
    if (Platform.OS === "web") {
      return localStorage.getItem("access_token") || "";
    }
    return (await SecureStore.getItemAsync("access_token")) || "";
  };

  const handleUnauthorized = () => {
    showMessage("Session Expired", "Please log in again.");
    if (Platform.OS === "web") {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user_role");
    } else {
      void SecureStore.deleteItemAsync("access_token");
      void SecureStore.deleteItemAsync("user_role");
    }
    router.replace("/");
  };

  const handleGstinChange = (value: string) => {
    const normalized = value.toUpperCase();
    setGstin(normalized);
    if (/^\d{2}/.test(normalized)) {
      setStateCode(normalized.slice(0, 2));
    }
  };

  const requestHeaders = async () => {
    const token = await getToken();
    return token
      ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
      : null;
  };

  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);
      const headers = await requestHeaders();

      if (!headers) {
        setCustomers([]);
        setInactiveCustomers([]);
        return;
      }

      const url = search.trim()
        ? `${API_URL}/customers/search?name=${encodeURIComponent(search.trim())}`
        : `${API_URL}/customers`;

      const response = await fetch(url, { headers });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        showMessage("Error", data.detail || "Failed to load customers.");
        return;
      }

      setCustomers(Array.isArray(data) ? data : []);

      const inactiveResponse = await fetch(`${API_URL}/customers/inactive`, {
        headers,
      });

      if (inactiveResponse.status === 401) {
        handleUnauthorized();
        return;
      }

      if (inactiveResponse.ok) {
        const inactiveData = await inactiveResponse.json();
        setInactiveCustomers(Array.isArray(inactiveData) ? inactiveData : []);
      } else {
        setInactiveCustomers([]);
      }
    } catch (error) {
      console.error("Load customers error:", error);
      showMessage("Connection Error", "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      void loadCustomers();
    }, [loadCustomers])
  );

  const resetForm = () => {
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setGstin("");
    setStateName("");
    setStateCode("");
    setEditingCustomerId(null);
    setShowForm(false);
  };

  const openAddForm = () => {
    setEditingCustomerId(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setGstin("");
    setStateName("");
    setStateCode("");
    setShowForm(true);
  };

  const openEditForm = (customer: Customer) => {
    setEditingCustomerId(customer.customer_id);
    setName(customer.customer_name || "");
    setPhone(customer.phone || "");
    setEmail(customer.email || "");
    setAddress(customer.address || "");
    setGstin(customer.gstin || "");
    setStateName(customer.state || "");
    setStateCode(customer.state_code || "");
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      showMessage("Required Field", "Customer name is required.");
      return;
    }

    if (saving) return;

    try {
      setSaving(true);
      const headers = await requestHeaders();

      if (!headers) {
        showMessage("Error", "Authentication token not found. Please log in.");
        return;
      }

      const isEditing = editingCustomerId !== null;
      const url = isEditing
        ? `${API_URL}/customers/${editingCustomerId}`
        : `${API_URL}/customers`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers,
        body: JSON.stringify({
          customer_name: name.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          address: address.trim() || null,
          gstin: gstin.trim().toUpperCase() || null,
          state: stateName.trim() || null,
          state_code: stateCode.trim() || null,
        }),
      });

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok) {
        showMessage("Error", data.detail || "Unable to save customer.");
        return;
      }

      showMessage("Success", isEditing
        ? "Customer updated successfully."
        : "Customer added successfully.");

      resetForm();
      await loadCustomers();
    } catch (error) {
      console.error("Save customer error:", error);
      showMessage("Error", "Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  const deleteCustomer = async (customerId: number) => {
    const confirmed = await confirm(
      "Delete Customer",
      "Are you sure you want to delete this customer?",
      "Delete",
      true,
    );

    if (!confirmed) return;

    try {
      const headers = await requestHeaders();

      if (!headers) {
        showMessage("Error", "Authentication token not found.");
        return;
      }

      const response = await fetch(`${API_URL}/customers/${customerId}`, {
        method: "DELETE",
        headers,
      });

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 403) {
        showMessage("Access Denied", "Only an admin can delete customers.");
        return;
      }

      if (!response.ok) {
        showMessage("Error", data.detail || "Failed to delete customer.");
        return;
      }

      showMessage("Success", "Customer deleted successfully.");
      await loadCustomers();
    } catch (error) {
      console.error("Delete customer error:", error);
      showMessage("Error", "Unable to connect to the server.");
    }
  };

  const restoreCustomer = async (customerId: number) => {
    const confirmed = await confirm(
      "Restore Customer",
      "Restore this customer?",
      "Restore",
    );

    if (!confirmed) return;

    try {
      const headers = await requestHeaders();

      if (!headers) {
        showMessage("Error", "Authentication token not found.");
        return;
      }

      const response = await fetch(`${API_URL}/customers/${customerId}/restore`, {
        method: "PUT",
        headers,
      });

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 403) {
        showMessage("Access Denied", "Only an admin can restore customers.");
        return;
      }

      if (!response.ok) {
        showMessage("Error", data.detail || "Failed to restore customer.");
        return;
      }

      showMessage("Success", "Customer restored successfully.");
      await loadCustomers();
    } catch (error) {
      console.error("Restore customer error:", error);
      showMessage("Error", "Unable to connect to the server.");
    }
  };

  const viewSalesHistory = async (customerId: number) => {
    try {
      setSelectedCustomerId(customerId);
      setSalesHistory([]);
      setSalesHistoryLoading(true);

      const headers = await requestHeaders();

      if (!headers) {
        showMessage("Error", "Authentication token not found.");
        return;
      }

      const response = await fetch(`${API_URL}/customers/${customerId}/sales`, {
        headers,
      });

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 404) {
        showMessage("Error", "Customer not found.");
        setSelectedCustomerId(null);
        return;
      }

      if (!response.ok) {
        showMessage("Error", data.detail || "Failed to load sales history.");
        return;
      }

      setSalesHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Sales history error:", error);
      showMessage("Error", "Failed to load sales history.");
    } finally {
      setSalesHistoryLoading(false);
    }
  };

  const closeSalesHistory = () => {
    setSalesHistory([]);
    setSelectedCustomerId(null);
  };

  const logout = async () => {
    if (Platform.OS === "web") {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user_role");
    } else {
      await SecureStore.deleteItemAsync("access_token");
      await SecureStore.deleteItemAsync("user_role");
    }
    router.replace("/");
  };

  const navigate = (path: string) => {
    router.replace(path as any);
  };

  const renderNavItem = (item: typeof NAV_ITEMS[number]) => {
    const active = item.path === "/customers";

    return (
      <TouchableOpacity
        key={item.path}
        style={[styles.navItem, active && styles.navItemActive, !isDesktop && styles.mobileNavItem]}
        onPress={() => navigate(item.path)}
      >
        <Text style={[styles.navIcon, active && styles.navTextActive]}>{item.icon}</Text>
        <Text style={[styles.navText, active && styles.navTextActive]}>{item.label}</Text>
      </TouchableOpacity>
    );
  };

  const renderCustomerCard = (customer: Customer, inactive = false) => (
    <View key={customer.customer_id} style={[styles.customerCard, inactive && styles.inactiveCard]}>
      <View style={styles.customerTopRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(customer.customer_name || "C").trim().charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.customerHeading}>
          <Text style={styles.customerName}>{customer.customer_name}</Text>
          <Text style={styles.customerId}>Customer ID: #{customer.customer_id}</Text>
        </View>
        {inactive && <Text style={styles.inactiveBadge}>Inactive</Text>}
      </View>

      <View style={styles.customerDetails}>
        <Text style={styles.customerInfo}>☎  {customer.phone || "Phone not provided"}</Text>
        <Text style={styles.customerInfo}>✉  {customer.email || "Email not provided"}</Text>
        {!inactive && (
          <>
            <Text style={styles.customerInfo}>⌖  {customer.address || "Address not provided"}</Text>
            <Text style={styles.customerInfo}>GSTIN: {customer.gstin || "Unregistered"}</Text>
            <Text style={styles.customerInfo}>State: {customer.state || "Not provided"}{customer.state_code ? ` (${customer.state_code})` : ""}</Text>
          </>
        )}
      </View>

      {inactive ? (
        <TouchableOpacity style={styles.restoreButton} onPress={() => void restoreCustomer(customer.customer_id)}>
          <Text style={styles.actionButtonText}>↻  Restore Customer</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.actionRow}>
          <TouchableOpacity style={[styles.actionButton, styles.editButton]} onPress={() => openEditForm(customer)}>
            <Text style={styles.actionButtonText}>✎  Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.historyButton]} onPress={() => void viewSalesHistory(customer.customer_id)}>
            <Text style={styles.actionButtonText}>▤  Sales History</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionButton, styles.deleteButton]} onPress={() => void deleteCustomer(customer.customer_id)}>
            <Text style={styles.actionButtonText}>⌫  Delete</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.app}>
      {isDesktop && !inAppShell ? (
        <View style={styles.sidebar}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}><Text style={styles.brandIconText}>S</Text></View>
            <View>
              <Text style={styles.brandTitle}>ShopBilling</Text>
              <Text style={styles.brandSubtitle}>MANAGEMENT SYSTEM</Text>
            </View>
          </View>

          <Text style={styles.navSectionLabel}>MAIN MENU</Text>
          <ScrollView style={styles.sidebarMenuScroll} contentContainerStyle={styles.sidebarMenuContent} showsVerticalScrollIndicator nestedScrollEnabled>
            {NAV_ITEMS.map(renderNavItem)}
          </ScrollView>

          <View style={styles.sidebarBottom}>
            <Text style={styles.sidebarHint}>Manage your shop with ease.</Text>
            <TouchableOpacity style={styles.logoutButton} onPress={() => void logout()}>
              <Text style={styles.logoutText}>↪  Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      <View style={styles.main}>
        {!isDesktop && !inAppShell && (
          <View style={styles.mobileHeader}>
            <View>
              <Text style={styles.brandTitle}>ShopBilling</Text>
              <Text style={styles.mobileSubtitle}>Management System</Text>
            </View>
            <TouchableOpacity style={styles.mobileLogout} onPress={() => void logout()}>
              <Text style={styles.mobileLogoutText}>Logout</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isDesktop && !inAppShell && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mobileNav}>
            {NAV_ITEMS.map(renderNavItem)}
          </ScrollView>
        )}

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
          <View style={styles.pageHeader}>
            <View style={styles.pageHeading}>
              <Text style={styles.eyebrow}>MANAGEMENT</Text>
              <Text style={styles.pageTitle}>Customers</Text>
              <Text style={styles.pageDescription}>Manage customer details, previous purchases, and inactive accounts.</Text>
            </View>
            <TouchableOpacity style={styles.primaryButton} onPress={() => showForm ? resetForm() : openAddForm()}>
              <Text style={styles.primaryButtonText}>{showForm ? "Cancel" : "+ Add Customer"}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.statRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>ACTIVE CUSTOMERS</Text>
              <Text style={styles.statValue}>{customers.length}</Text>
              <Text style={styles.statFootnote}>Customers in current list</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>INACTIVE CUSTOMERS</Text>
              <Text style={styles.statValue}>{inactiveCustomers.length}</Text>
              <Text style={styles.statFootnote}>Can be restored</Text>
            </View>
          </View>

          {showForm && (
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>{editingCustomerId !== null ? "Edit Customer" : "Add New Customer"}</Text>
              <Text style={styles.formDescription}>Enter the customer's contact information below.</Text>

              <View style={styles.formGrid}>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>CUSTOMER NAME *</Text>
                  <TextInput style={styles.input} placeholder="Enter full name" value={name} onChangeText={setName} />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>PHONE NUMBER</Text>
                  <TextInput style={styles.input} placeholder="Enter phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
                  <TextInput style={styles.input} placeholder="Enter email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>ADDRESS</Text>
                  <TextInput style={styles.input} placeholder="House, street, city, PIN" value={address} onChangeText={setAddress} />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>CUSTOMER GSTIN</Text>
                  <TextInput style={styles.input} placeholder="15-character GSTIN (optional)" value={gstin} onChangeText={handleGstinChange} autoCapitalize="characters" maxLength={15} />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>STATE / PLACE OF SUPPLY</Text>
                  <TextInput style={styles.input} placeholder="e.g. Gujarat" value={stateName} onChangeText={setStateName} />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>GST STATE CODE</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="2-digit code (auto-filled from GSTIN)"
                    value={stateCode}
                    onChangeText={setStateCode}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
              </View>

              <View style={styles.formActions}>
                <TouchableOpacity style={styles.cancelButton} onPress={resetForm}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.primaryButton, saving && styles.disabledButton]} onPress={() => void handleSave()} disabled={saving}>
                  <Text style={styles.primaryButtonText}>
                    {saving ? "Saving..." : editingCustomerId !== null ? "Update Customer" : "Save Customer"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Active Customers</Text>
              <Text style={styles.sectionDescription}>View and manage your registered customers.</Text>
            </View>
            <Text style={styles.countBadge}>{customers.length} customers</Text>
          </View>

          <View style={styles.searchRow}>
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search customers by name..."
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={() => void loadCustomers()}
              returnKeyType="search"
            />
            <TouchableOpacity style={styles.searchButton} onPress={() => void loadCustomers()}>
              <Text style={styles.searchButtonText}>Search</Text>
            </TouchableOpacity>
            {search.length > 0 && (
              <TouchableOpacity style={styles.clearSearch} onPress={() => setSearch("")}>
                <Text style={styles.clearSearchText}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={palette.primary} style={styles.loader} />
          ) : customers.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyIcon}>♙</Text>
              <Text style={styles.emptyTitle}>No customers found</Text>
              <Text style={styles.emptyText}>
                {search ? "Try a different search or clear your search." : "Add your first customer to get started."}
              </Text>
              {!search && (
                <TouchableOpacity style={styles.primaryButton} onPress={openAddForm}>
                  <Text style={styles.primaryButtonText}>+ Add Customer</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.customerGrid}>
              {customers.map((customer) => renderCustomerCard(customer))}
            </View>
          )}

          {selectedCustomerId !== null && (
            <View style={styles.historySection}>
              <View style={styles.historyHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Customer Sales History</Text>
                  <Text style={styles.sectionDescription}>Previous bills for customer #{selectedCustomerId}.</Text>
                </View>
                <TouchableOpacity style={styles.cancelButton} onPress={closeSalesHistory}>
                  <Text style={styles.cancelButtonText}>✕ Close</Text>
                </TouchableOpacity>
              </View>

              {salesHistoryLoading ? (
                <ActivityIndicator size="large" color={palette.primary} style={styles.loader} />
              ) : salesHistory.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyIcon}>▤</Text>
                  <Text style={styles.emptyTitle}>No sales found</Text>
                  <Text style={styles.emptyText}>This customer has no previous sales.</Text>
                </View>
              ) : (
                <>
                  <Text style={styles.historyCount}>{salesHistory.length} sales found</Text>
                  {salesHistory.map((sale) => (
                    <View key={sale.sale_id} style={styles.saleCard}>
                      <View style={styles.saleTopRow}>
                        <View>
                          <Text style={styles.saleId}>Sale #{sale.sale_id}</Text>
                          <Text style={styles.saleDate}>
                            {sale.sale_date ? new Date(sale.sale_date).toLocaleString() : "Date unavailable"}
                          </Text>
                        </View>
                        <Text style={styles.saleAmount}>₹{Number(sale.total_amount || 0).toFixed(2)}</Text>
                      </View>
                      <View style={styles.saleDivider} />
                      <Text style={styles.salePayment}>Payment method: {sale.payment_method || "Not available"}</Text>
                    </View>
                  ))}
                </>
              )}
            </View>
          )}

          <View style={styles.inactiveSection}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Inactive Customers</Text>
                <Text style={styles.sectionDescription}>Restore customers that were previously deactivated.</Text>
              </View>
              <Text style={styles.inactiveCountBadge}>{inactiveCustomers.length} inactive</Text>
            </View>

            {inactiveCustomers.length === 0 ? (
              <View style={styles.inactiveEmpty}>
                <Text style={styles.emptyText}>No inactive customers.</Text>
              </View>
            ) : (
              <View style={styles.customerGrid}>
                {inactiveCustomers.map((customer) => renderCustomerCard(customer, true))}
              </View>
            )}
          </View>

          <Text style={styles.footerText}>ShopBilling Management System · Customers</Text>
        </ScrollView>
      </View>
    </View>
  );
}

function createStyles(palette: AppTheme) {
  return StyleSheet.create({
  app: { flex: 1, flexDirection: "row", backgroundColor: palette.background, minHeight: "100%" },
  sidebar: { width: 248, height: "100vh" as any, flexShrink: 0, backgroundColor: palette.sidebar, borderRightWidth: 1, borderRightColor: palette.border, paddingHorizontal: 16, paddingTop: 26, paddingBottom: 18, overflow: "hidden" },
  brand: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, marginBottom: 38, gap: 11 },
  brandIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: palette.primary, alignItems: "center", justifyContent: "center" },
  brandIconText: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  brandTitle: { fontSize: 24, fontWeight: "800", color: palette.sidebarText },
  brandSubtitle: { fontSize: 11, color: palette.sidebarMuted, fontWeight: "700", letterSpacing: 1.1, marginTop: 3 },
  sidebarMenuScroll: { flex: 1, minHeight: 0 },
  sidebarMenuContent: { paddingBottom: 16 },
  navSectionLabel: { fontSize: 12, fontWeight: "800", color: palette.sidebarMuted, letterSpacing: 1.3, paddingHorizontal: 12, marginBottom: 12 },
  navItem: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 13, borderRadius: 10, marginBottom: 5 },
  navItemActive: { backgroundColor: palette.sidebarActive },
  navIcon: { width: 22, textAlign: "center", color: palette.sidebarMuted, fontSize: 24 },
  navText: { fontSize: 17, fontWeight: "600", color: palette.sidebarMuted },
  navTextActive: { color: palette.sidebarText, fontWeight: "800" },
  sidebarBottom: { marginTop: "auto", padding: 10 },
  sidebarHint: { color: palette.sidebarMuted, fontSize: 15, marginBottom: 14 },
  logoutButton: { borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 12 },
  logoutText: { color: palette.danger, fontWeight: "700", fontSize: 17 },
  main: { flex: 1, minWidth: 0 },
  mobileHeader: { backgroundColor: palette.surface, paddingHorizontal: 18, paddingVertical: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderColor: palette.border },
  mobileSubtitle: { color: palette.muted, fontSize: 13, marginTop: 3 },
  mobileLogout: { backgroundColor: palette.dangerSoft, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8 },
  mobileLogoutText: { color: palette.danger, fontWeight: "700", fontSize: 15 },
  mobileNav: { flexGrow: 0, backgroundColor: palette.surface, borderBottomWidth: 1, borderColor: palette.border, paddingVertical: 8, paddingHorizontal: 8 },
  mobileNavItem: { paddingHorizontal: 12, marginHorizontal: 3, marginBottom: 0, minHeight: 40, gap: 6 },
  content: { flex: 1 },
  contentContainer: { padding: 24, paddingBottom: 36, maxWidth: 1500, width: "100%", alignSelf: "center" },
  pageHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 24, flexWrap: "wrap" },
  pageHeading: { flex: 1, minWidth: 220 },
  eyebrow: { color: palette.primary, fontSize: 12, fontWeight: "800", letterSpacing: 1.5, marginBottom: 7 },
  pageTitle: { color: palette.text, fontSize: 36, fontWeight: "800" },
  pageDescription: { color: palette.muted, fontSize: 17, marginTop: 7, lineHeight: 24 },
  primaryButton: { backgroundColor: palette.primary, paddingHorizontal: 17, paddingVertical: 12, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 17 },
  disabledButton: { opacity: 0.6 },
  statRow: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginBottom: 25 },
  statCard: { flex: 1, minWidth: 170, backgroundColor: palette.surface, padding: 19, borderRadius: 13, borderWidth: 1, borderColor: palette.border },
  statLabel: { color: palette.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  statValue: { color: palette.text, fontSize: 35, fontWeight: "800", marginTop: 11 },
  statFootnote: { color: palette.muted, fontSize: 13, marginTop: 5 },
  formCard: { backgroundColor: palette.surface, padding: 22, borderRadius: 14, borderWidth: 1, borderColor: palette.border, marginBottom: 26 },
  cardTitle: { fontSize: 24, fontWeight: "800", color: palette.text },
  formDescription: { color: palette.muted, fontSize: 15, marginTop: 5, marginBottom: 20 },
  formGrid: { flexDirection: "row", flexWrap: "wrap", gap: 15 },
  field: { flexGrow: 1, flexBasis: 250, minWidth: 0 },
  fieldLabel: { color: palette.textSecondary, fontSize: 12, fontWeight: "800", letterSpacing: 0.7, marginBottom: 8 },
  input: { backgroundColor: palette.surfaceAlt, borderWidth: 1, borderColor: palette.border, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 12, fontSize: 18, color: palette.text },
  formActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 20, flexWrap: "wrap" },
  cancelButton: { paddingHorizontal: 15, paddingVertical: 11, borderRadius: 9, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, alignItems: "center", justifyContent: "center" },
  cancelButtonText: { color: palette.textSecondary, fontSize: 15, fontWeight: "700" },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 15 },
  sectionTitle: { color: palette.text, fontSize: 24, fontWeight: "800" },
  sectionDescription: { color: palette.muted, fontSize: 15, marginTop: 5, lineHeight: 21 },
  countBadge: { backgroundColor: palette.primarySoft, color: palette.primary, overflow: "hidden", borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7, fontSize: 13, fontWeight: "800" },
  inactiveCountBadge: { backgroundColor: palette.warningSoft, color: palette.warning, overflow: "hidden", borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7, fontSize: 13, fontWeight: "800" },
  searchRow: { flexDirection: "row", alignItems: "center", backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 10, paddingLeft: 12, paddingRight: 7, marginBottom: 18, gap: 7 },
  searchIcon: { fontSize: 28, color: palette.muted },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 12, fontSize: 17, color: palette.text },
  searchButton: { backgroundColor: palette.primarySoft, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 7 },
  searchButtonText: { color: palette.primary, fontSize: 15, fontWeight: "800" },
  clearSearch: { paddingHorizontal: 7, paddingVertical: 9 },
  clearSearchText: { color: palette.muted, fontSize: 15, fontWeight: "700" },
  loader: { paddingVertical: 35 },
  customerGrid: { flexDirection: "row", flexWrap: "wrap", gap: 15 },
  customerCard: { backgroundColor: palette.surface, borderRadius: 13, borderWidth: 1, borderColor: palette.border, padding: 18, flexGrow: 1, flexBasis: 310, minWidth: 0 },
  customerTopRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  avatar: { width: 42, height: 42, borderRadius: 13, backgroundColor: palette.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: palette.primary, fontSize: 22, fontWeight: "800" },
  customerHeading: { flex: 1, minWidth: 0 },
  customerName: { fontSize: 19, fontWeight: "800", color: palette.text },
  customerId: { color: palette.muted, fontSize: 12, marginTop: 4 },
  customerDetails: { borderTopWidth: 1, borderTopColor: palette.divider, marginTop: 15, paddingTop: 12, gap: 9 },
  customerInfo: { color: palette.textSecondary, fontSize: 15, lineHeight: 22 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 16 },
  actionButton: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  actionButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  editButton: { backgroundColor: "#D97706" },
  historyButton: { backgroundColor: palette.primary },
  deleteButton: { backgroundColor: palette.danger },
  emptyCard: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 13, padding: 30, alignItems: "center", marginBottom: 20 },
  emptyIcon: { color: palette.muted, fontSize: 43, marginBottom: 10 },
  emptyTitle: { color: palette.text, fontSize: 20, fontWeight: "800" },
  emptyText: { color: palette.muted, fontSize: 15, textAlign: "center", marginTop: 7, marginBottom: 14, lineHeight: 22 },
  historySection: { backgroundColor: palette.primarySoft, borderWidth: 1, borderColor: palette.border, borderRadius: 14, padding: 19, marginTop: 25 },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 15 },
  historyCount: { color: palette.primary, fontSize: 15, fontWeight: "800", marginBottom: 10 },
  saleCard: { backgroundColor: palette.surface, borderRadius: 10, borderWidth: 1, borderColor: palette.border, padding: 15, marginBottom: 10 },
  saleTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  saleId: { color: palette.text, fontWeight: "800", fontSize: 18 },
  saleDate: { color: palette.muted, fontSize: 13, marginTop: 5 },
  saleAmount: { color: palette.success, fontSize: 21, fontWeight: "800" },
  saleDivider: { height: 1, backgroundColor: palette.divider, marginVertical: 12 },
  salePayment: { color: palette.textSecondary, fontSize: 15 },
  inactiveSection: { marginTop: 30 },
  inactiveCard: { backgroundColor: palette.warningSoft, borderColor: palette.warning },
  inactiveBadge: { color: palette.warning, backgroundColor: palette.warningSoft, borderRadius: 6, overflow: "hidden", paddingHorizontal: 7, paddingVertical: 5, fontSize: 12, fontWeight: "800" },
  restoreButton: { backgroundColor: "#15945A", padding: 11, borderRadius: 8, alignItems: "center", marginTop: 16 },
  inactiveEmpty: { backgroundColor: palette.surface, padding: 18, borderRadius: 10, borderWidth: 1, borderColor: palette.border },
  footerText: { textAlign: "center", color: palette.muted, fontSize: 12, marginTop: 35 },
  });
}
