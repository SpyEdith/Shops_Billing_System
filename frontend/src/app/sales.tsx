import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";
import { API_URL } from "../constants/api";
import { downloadPdf, escapeHtml, formatPdfMoney } from "../utils/pdf";
import { useAppShell } from "@/components/app-shell";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppAlert } from "@/components/app-alert";

const buildTaxInvoiceHtml = (invoice: any) => {
  const sale = invoice.sale ?? invoice;
  const items = invoice.items ?? invoice.sale_items ?? [];
  const seller = invoice.seller ?? {};
  const customer = invoice.customer ?? {};
  const itemRows = items.map((item: any, index: number) => `
    <tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(item.product_name ?? `Product #${item.product_id ?? ""}`)}</td>
      <td class="number">${escapeHtml(item.quantity ?? 0)}</td>
      <td class="number">${formatPdfMoney(item.price)}</td>
      <td class="number"><strong>${formatPdfMoney(item.line_total ?? item.subtotal)}</strong></td>
    </tr>`).join("");

  return `<!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 14mm; }
          body { font-family: Arial, sans-serif; color: #202b3d; padding: 0; font-size: 10px; line-height: 1.45; }
          .invoice-page { width: 100%; max-width: 760px; margin: 0 auto; padding: 10px; }
          h1 { margin: 0 0 6px; font-size: 21px; }
          h2 { font-size: 11px; margin: 0 0 6px; }
          p { margin: 4px 0; }
          .heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 14px; border-bottom: 1px solid #cbd5e1; }
          .seller-name { font-size: 15px; font-weight: bold; margin-bottom: 4px; }
          .invoice-meta { text-align: right; min-width: 190px; }
          .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 14px 0 18px; }
          .box { border: 1px solid #d5dbe5; border-radius: 4px; padding: 10px 12px; min-height: 78px; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; table-layout: fixed; }
          th, td { padding: 8px 10px; border-bottom: 1px solid #dce2eb; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; border-top: 1px solid #dce2eb; }
          th:nth-child(1) { width: 7%; }
          th:nth-child(2) { width: 39%; }
          th:nth-child(3) { width: 14%; }
          th:nth-child(4), th:nth-child(5) { width: 20%; }
          .number { text-align: right; white-space: nowrap; }
          .grand-total { margin-top: 14px; padding: 10px 12px; border-top: 2px solid #334155; font-size: 14px; font-weight: bold; }
        </style>
      </head>
      <body>
        <main class="invoice-page">
        <div class="heading">
          <div>
            <div class="seller-name">${escapeHtml(seller.name || "Seller details not configured")}</div>
            <div>${escapeHtml(seller.address || "Seller address not configured")}</div>
            <div>GSTIN: ${escapeHtml(seller.gstin || "Not configured")}</div>
            <div>${escapeHtml([seller.phone, seller.email].filter(Boolean).join(" · ") || "")}</div>
          </div>
          <div class="invoice-meta">
            <h1>TAX INVOICE</h1>
            <p>Invoice No: <strong>${escapeHtml(sale.invoice_number ?? sale.sale_id ?? sale.invoice_id ?? "")}</strong></p>
            <p>Date: ${escapeHtml(String(sale.sale_date ?? sale.date ?? ""))}</p>
            <p>Payment: ${escapeHtml(sale.payment_method || "—")}</p>
          </div>
        </div>
        <div class="columns">
          <div class="box">
            <h2>Bill To / Recipient</h2>
            <strong>${escapeHtml(customer.customer_name ?? sale.customer_name ?? "Walk-in Customer")}</strong>
            <p>${escapeHtml(customer.address || "Address not provided")}</p>
            <p>Phone: ${escapeHtml(customer.phone || "—")} · Email: ${escapeHtml(customer.email || "—")}</p>
            ${customer.gstin ? `<p>Customer GSTIN: ${escapeHtml(customer.gstin)}</p>` : ""}
          </div>
          <div class="box">
            <h2>Place of Supply</h2>
            <p>${escapeHtml(invoice.place_of_supply || customer.state || seller.state || "Not provided")}</p>
          </div>
        </div>
        <table>
          <thead><tr>
            <th>#</th><th>Product</th><th>Quantity</th><th>Unit Price</th><th>Amount</th>
          </tr></thead>
          <tbody>${itemRows || '<tr><td colspan="5">No line items</td></tr>'}</tbody>
        </table>
        <p class="grand-total number">Invoice Total: ${formatPdfMoney(sale.total_amount ?? invoice.total_amount)}</p>
        </main>
      </body>
    </html>`;
};

const NAV_ITEMS = [
  { label: "Dashboard", route: "/dashboard", icon: "▦" },
  { label: "Billing", route: "/billing", icon: "▤" },
  { label: "Products", route: "/products", icon: "□" },
  { label: "Customers", route: "/customers", icon: "♙" },
  { label: "Sales History", route: "/sales", icon: "↗" },
  { label: "Reports", route: "/reports", icon: "▥" },
];

export default function Sales() {
  const { mode } = useThemeMode();
  const { showAlert } = useAppAlert();
  const showMessage = showAlert;
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const inAppShell = useAppShell();

  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSaleId, setSelectedSaleId] = useState<number | null>(null);
  const [saleItems, setSaleItems] = useState<any[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [searchSaleId, setSearchSaleId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [filterError, setFilterError] = useState("");
  const [userRole, setUserRole] = useState("");
  const [exportingSaleId, setExportingSaleId] = useState<number | null>(null);

  const getToken = async () => {
    if (Platform.OS === "web") {
      return localStorage.getItem("access_token");
    }

    return await SecureStore.getItemAsync("access_token");
  };

  const loadSales = async (start?: string, end?: string) => {
    try {
      setLoading(true);

      const token = await getToken();

      if (!token) {
        showMessage("Login Required", "Please log in again.");
        router.replace("/");
        return;
      }

      const params = new URLSearchParams();

      if (start) params.append("start_date", start);
      if (end) params.append("end_date", end);

      const query = params.toString();
      const url = `${API_URL}/sales${query ? `?${query}` : ""}`;

      const response = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        showMessage("Session Expired", "Please log in again.");
        router.replace("/");
        return;
      }

      if (!response.ok) {
        throw new Error(data.detail || "Failed to load sales.");
      }

      setSales(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Load sales error:", error);

      showMessage(
        "Error",
        error instanceof Error
          ? error.message
          : "Something went wrong while loading sales."
      );
    } finally {
      setLoading(false);
    }
  };

  const viewSaleDetails = async (saleId: number) => {
    try {
      setSelectedSaleId(saleId);
      setSaleItems([]);
      setDetailsLoading(true);

      const token = await getToken();

      if (!token) {
        showMessage("Login Required", "Please log in again.");
        router.replace("/");
        return;
      }

      const response = await fetch(`${API_URL}/sales/${saleId}/items`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        showMessage("Session Expired", "Please log in again.");
        router.replace("/");
        return;
      }

      if (!response.ok) {
        throw new Error(data.detail || "Failed to load sale details.");
      }

      setSaleItems(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Sale details error:", error);

      showMessage(
        "Error",
        error instanceof Error
          ? error.message
          : "Unable to load sale details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const closeSaleDetails = () => {
    setSelectedSaleId(null);
    setSaleItems([]);
  };

  const downloadSaleInvoice = async (sale: any) => {
    try {
      setExportingSaleId(Number(sale.sale_id));
      const token = await getToken();
      if (!token) throw new Error("Please log in again.");

      const response = await fetch(`${API_URL}/sales/${sale.sale_id}/invoice`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const invoice = await response.json();
      if (!response.ok) throw new Error(invoice.detail || "Unable to load invoice details.");
      await downloadPdf(`Tax-Invoice-${sale.sale_id}`, buildTaxInvoiceHtml(invoice));
    } catch (error) {
      showMessage("PDF Export Failed", error instanceof Error ? error.message : "Unable to create invoice PDF.");
    } finally {
      setExportingSaleId(null);
    }
  };

  const applyDateFilter = () => {
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    if (startDate && !datePattern.test(startDate)) {
      setFilterError("Enter the start date as YYYY-MM-DD.");
      return;
    }

    if (endDate && !datePattern.test(endDate)) {
      setFilterError("Enter the end date as YYYY-MM-DD.");
      return;
    }

    if (startDate && endDate && startDate > endDate) {
      setFilterError("Start date cannot be later than end date.");
      return;
    }

    setFilterError("");
    closeSaleDetails();
    loadSales(startDate || undefined, endDate || undefined);
  };

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setSearchSaleId("");
    setFilterError("");
    closeSaleDetails();
    loadSales();
  };

  const logout = async () => {
    try {
      if (Platform.OS === "web") {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user_role");
      } else {
        await SecureStore.deleteItemAsync("access_token");
        await SecureStore.deleteItemAsync("user_role");
      }

      router.replace("/");
    } catch (error) {
      console.error("Logout error:", error);
      showMessage("Error", "Unable to log out. Please try again.");
    }
  };

  useEffect(() => {
    if (Platform.OS === "web") {
      setUserRole(localStorage.getItem("user_role") || "");
    } else {
      SecureStore.getItemAsync("user_role").then((role) => {
        setUserRole(role || "");
      });
    }

    loadSales();
  }, []);

  const formatDate = (date: string) => {
    if (!date) return "N/A";

    const parsedDate = new Date(date);

    return Number.isNaN(parsedDate.getTime())
      ? date
      : parsedDate.toLocaleString();
  };

  const filteredSales = sales.filter((sale) =>
    String(sale.invoice_number || sale.sale_id)
      .toLowerCase()
      .includes(searchSaleId.trim().toLowerCase())
  );

  const totalBills = filteredSales.length;

  const totalRevenue = filteredSales.reduce(
    (total, sale) => total + Number(sale.total_amount || 0),
    0
  );

  const averageBill = totalBills ? totalRevenue / totalBills : 0;

  const renderNavigation = (mobile = false) => {
    if (mobile) {
      return (
        <View style={styles.mobileNavigation}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.mobileNavContent}
          >
            {NAV_ITEMS.map((item) => {
              const active = item.route === "/sales";

              return (
                <TouchableOpacity
                  key={item.route}
                  style={[
                    styles.mobileNavItem,
                    active && styles.navItemActive,
                  ]}
                  onPress={() => router.push(item.route as any)}
                >
                  <Text
                    style={[
                      styles.mobileNavText,
                      active && styles.navItemTextActive,
                    ]}
                  >
                    {item.icon} {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      );
    }

    return (
      <View style={styles.sidebar}>
        <View style={styles.brandContainer}>
          <View style={styles.brandIcon}>
            <Text style={styles.brandIconText}>S</Text>
          </View>

          <View>
            <Text style={styles.brandTitle}>ShopBilling</Text>
            <Text style={styles.brandSubtitle}>MANAGEMENT SYSTEM</Text>
          </View>
        </View>

        <Text style={styles.navSectionTitle}>MAIN MENU</Text>
        <ScrollView style={styles.sidebarMenuScroll} contentContainerStyle={styles.sidebarMenuContent} showsVerticalScrollIndicator nestedScrollEnabled>
        {NAV_ITEMS.map((item) => {
          const active = item.route === "/sales";

          return (
            <TouchableOpacity
              key={item.route}
              style={[styles.navItem, active && styles.navItemActive]}
              onPress={() => router.push(item.route as any)}
            >
              <Text
                style={[
                  styles.navIcon,
                  active && styles.navItemTextActive,
                ]}
              >
                {item.icon}
              </Text>

              <Text
                style={[
                  styles.navItemText,
                  active && styles.navItemTextActive,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
        </ScrollView>

        <View style={styles.sidebarBottom}>
          <Text style={styles.sidebarFooterText}>
            Manage your shop with ease.
          </Text>

          <Text style={styles.roleText}>
            Role: {userRole || "User"}
          </Text>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={logout}
          >
            <Text style={styles.logoutButtonText}>↪ Logout</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.appContainer}>
      {isDesktop && !inAppShell && renderNavigation()}

      <View style={styles.mainContainer}>
        {!isDesktop && !inAppShell && renderNavigation(true)}

        <ScrollView
          style={styles.pageScroll}
          contentContainerStyle={[
            styles.pageContent,
            isDesktop && styles.desktopPageContent,
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* PAGE HEADER */}

          <View style={styles.pageHeader}>
            <View style={styles.headerTextContainer}>
              <Text style={styles.eyebrow}>MANAGEMENT</Text>
              <Text style={styles.pageTitle}>Sales History</Text>
              <Text style={styles.pageSubtitle}>
                Track bills, revenue, and product sales.
              </Text>
            </View>

            {!isDesktop && (
              <TouchableOpacity
                style={styles.mobileLogoutButton}
                onPress={logout}
              >
                <Text style={styles.mobileLogoutText}>Logout</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* SUMMARY CARDS */}

          <View style={styles.summaryGrid}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>TOTAL BILLS</Text>
              <Text style={styles.summaryValue}>{totalBills}</Text>
              <Text style={styles.summaryNote}>Matching sales</Text>
            </View>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>TOTAL REVENUE</Text>
              <Text style={styles.summaryValue}>
                ₹{totalRevenue.toFixed(2)}
              </Text>
              <Text style={styles.summaryNote}>Matching sales</Text>
            </View>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>AVERAGE BILL</Text>
              <Text style={styles.summaryValue}>
                ₹{averageBill.toFixed(2)}
              </Text>
              <Text style={styles.summaryNote}>Revenue per bill</Text>
            </View>
          </View>

          {/* SEARCH AND FILTERS */}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Search & Filters</Text>
            <Text style={styles.sectionDescription}>
              Find a specific bill or narrow sales by date.
            </Text>

            <Text style={styles.inputLabel}>Search by Sale ID</Text>

            <View style={styles.searchBox}>
              <Text style={styles.searchIcon}>⌕</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Enter Sale ID (e.g. 20)"
                placeholderTextColor={palette.muted}
                value={searchSaleId}
                onChangeText={setSearchSaleId}
                keyboardType="numeric"
              />

              {searchSaleId !== "" && (
                <TouchableOpacity onPress={() => setSearchSaleId("")}>
                  <Text style={styles.clearSearchText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.dateRow}>
              <View style={styles.dateField}>
                <Text style={styles.inputLabel}>Start Date</Text>
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={palette.muted}
                  value={startDate}
                  onChangeText={setStartDate}
                  keyboardType="numbers-and-punctuation"
                />
              </View>

              <View style={styles.dateField}>
                <Text style={styles.inputLabel}>End Date</Text>
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={palette.muted}
                  value={endDate}
                  onChangeText={setEndDate}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
            </View>

            {filterError !== "" && (
              <Text style={styles.errorText}>{filterError}</Text>
            )}

            <View style={styles.filterButtons}>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={applyDateFilter}
                disabled={loading}
              >
                <Text style={styles.primaryButtonText}>
                  {loading ? "Loading..." : "Apply Date Filter"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={clearFilters}
                disabled={loading}
              >
                <Text style={styles.secondaryButtonText}>Clear Filters</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* SALES LIST */}

          <View style={styles.section}>
            <View style={styles.listHeader}>
              <View>
                <Text style={styles.sectionTitle}>All Sales</Text>
                <Text style={styles.sectionDescription}>
                  Review previous bills and their items.
                </Text>
              </View>

              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() =>
                  loadSales(startDate || undefined, endDate || undefined)
                }
                disabled={loading}
              >
                <Text style={styles.refreshButtonText}>
                  ↻ Refresh
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.resultCountRow}>
              <Text style={styles.resultCount}>
                {filteredSales.length} sale(s) displayed
              </Text>
              {searchSaleId.trim() !== "" && (
                <Text style={styles.activeSearchBadge}>
                  Sale #{searchSaleId.trim()}
                </Text>
              )}
            </View>

            {loading ? (
              <ActivityIndicator size="large" style={styles.loader} />
            ) : filteredSales.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>▤</Text>
                <Text style={styles.emptyTitle}>No sales found</Text>
                <Text style={styles.emptyText}>
                  Try changing your search or date filters.
                </Text>
              </View>
            ) : (
              <View style={styles.salesGrid}>
                {filteredSales.map((sale) => {
                  const expanded = selectedSaleId === sale.sale_id;

                  return (
                    <View key={sale.sale_id} style={styles.saleCard}>
                      <View style={styles.saleHeader}>
                        <View style={styles.saleTitleGroup}>
                          <View style={styles.saleIcon}>
                            <Text style={styles.saleIconText}>₹</Text>
                          </View>

                          <View style={styles.saleTitleText}>
                            <Text style={styles.saleId}>
                              Invoice {sale.invoice_number || `INV-${sale.sale_id}`}
                            </Text>
                            <Text style={styles.saleDate}>
                              {formatDate(sale.sale_date)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.amountContainer}>
                          <Text style={styles.amountLabel}>TOTAL</Text>
                          <Text style={styles.saleAmount}>
                            ₹{Number(sale.total_amount || 0).toFixed(2)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.saleDivider} />

                      <View style={styles.saleInfoRow}>
                        <Text style={styles.saleInfoLabel}>Customer</Text>
                        <Text style={styles.saleInfoValue}>
                          {sale.customer_name || "Walk-in Customer"}
                        </Text>
                      </View>

                      <View style={styles.saleInfoRow}>
                        <Text style={styles.saleInfoLabel}>Payment</Text>
                        <View style={styles.paymentBadge}>
                          <Text style={styles.paymentText}>
                            {sale.payment_method || "N/A"}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                      <TouchableOpacity
                        style={[
                          styles.detailsButton,
                          expanded && styles.detailsButtonActive,
                          { flex: 1, marginTop: 0 },
                        ]}
                        onPress={() => {
                          if (expanded) {
                            closeSaleDetails();
                          } else {
                            viewSaleDetails(sale.sale_id);
                          }
                        }}
                      >
                        <Text
                          style={[
                            styles.detailsButtonText,
                            expanded && styles.detailsButtonTextActive,
                          ]}
                        >
                          {expanded
                            ? "−  Hide Details"
                            : "+  View Sale Details"}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.detailsButton, { flex: 1, marginTop: 0, backgroundColor: palette.primarySoft, borderColor: palette.border }]}
                        onPress={() => downloadSaleInvoice(sale)}
                        disabled={exportingSaleId === Number(sale.sale_id)}
                      >
                        <Text style={[styles.detailsButtonText, { color: palette.primary }]}>
                          {exportingSaleId === Number(sale.sale_id) ? "Preparing PDF..." : "↓  Download PDF"}
                        </Text>
                      </TouchableOpacity>
                      </View>

                      {expanded && (
                        <View style={styles.detailsContainer}>
                          <Text style={styles.detailsTitle}>
                            Items in this sale
                          </Text>

                          {detailsLoading ? (
                            <ActivityIndicator
                              size="small"
                              style={styles.loader}
                            />
                          ) : saleItems.length === 0 ? (
                            <Text style={styles.emptyText}>
                              No items found for this sale.
                            </Text>
                          ) : (
                            saleItems.map((item, index) => (
                              <View
                                key={
                                  item.sale_item_id ??
                                  `${item.product_id}-${index}`
                                }
                                style={styles.detailsItem}
                              >
                                <View style={styles.productRow}>
                                  <Text style={styles.detailsProductName}>
                                    Product #{item.product_id}
                                  </Text>

                                  <Text style={styles.detailsSubtotal}>
                                    ₹{Number(item.subtotal || 0).toFixed(2)}
                                  </Text>
                                </View>

                                <Text style={styles.itemMeta}>
                                  Quantity: {item.quantity} × ₹
                                  {Number(item.price || 0).toFixed(2)}
                                </Text>
                              </View>
                            ))
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          <Text style={styles.footerText}>
            ShopBilling · Sales Management
          </Text>
        </ScrollView>
      </View>
    </View>
  );
}

function createStyles(palette: AppTheme) {
  return StyleSheet.create({
  appContainer: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: palette.background,
  },

  // SIDEBAR

  sidebar: {
    width: 240,
    height: "100vh" as any,
    flexShrink: 0,
    backgroundColor: palette.sidebar,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    paddingHorizontal: 14,
    paddingTop: 20,
    paddingBottom: 16,
    overflow: "hidden",
  },
  sidebarMenuScroll: { flex: 1, minHeight: 0 },
  sidebarMenuContent: { paddingBottom: 16 },

  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 7,
    paddingBottom: 22,
    marginBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },

  brandIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  brandIconText: {
    color: "#ffffff",
    fontSize: 25,
    fontWeight: "900",
  },

  brandTitle: {
    fontSize: 19,
    fontWeight: "900",
    color: palette.sidebarText,
  },

  brandSubtitle: {
    fontSize: 10,
    fontWeight: "700",
    color: palette.sidebarMuted,
    letterSpacing: 0.6,
    marginTop: 3,
  },

  navSectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: palette.sidebarMuted,
    marginHorizontal: 12,
    marginBottom: 12,
    letterSpacing: 1,
  },

  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 10,
    marginBottom: 5,
  },

  navItemActive: {
    backgroundColor: palette.sidebarActive,
  },

  navIcon: {
    width: 15,
    textAlign: "center",
    color: palette.sidebarMuted,
    fontSize: 20,
  },

  navItemText: {
    color: palette.sidebarMuted,
    fontSize: 15,
    fontWeight: "600",
  },

  navItemTextActive: {
    color: palette.sidebarText,
    fontWeight: "800",
  },

  sidebarBottom: {
    marginTop: "auto",
    paddingHorizontal: 8,
    paddingTop: 16,
  },

  sidebarFooterText: {
    fontSize: 12,
    color: palette.sidebarMuted,
    marginBottom: 15,
  },

  roleText: {
    color: palette.sidebarMuted,
    fontSize: 12,
    marginBottom: 10,
  },

  logoutButton: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },

  logoutButtonText: {
    color: palette.danger,
    fontSize: 15,
    fontWeight: "800",
  },

  // MOBILE NAVIGATION

  mainContainer: {
    flex: 1,
    minWidth: 0,
  },

  mobileNavigation: {
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },

  mobileNavContent: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 5,
  },

  mobileNavItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },

  mobileNavText: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.muted,
  },

  pageScroll: {
    flex: 1,
  },

  pageContent: {
    padding: 16,
    paddingBottom: 35,
  },

  desktopPageContent: {
    paddingHorizontal: 30,
    paddingTop: 25,
    paddingBottom: 35,
  },

  // PAGE HEADER

  pageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginBottom: 22,
  },

  headerTextContainer: {
    flex: 1,
  },

  eyebrow: {
    color: palette.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 8,
  },

  pageTitle: {
    color: palette.text,
    fontSize: 34,
    fontWeight: "900",
  },

  pageSubtitle: {
    color: palette.muted,
    fontSize: 15,
    marginTop: 7,
  },

  mobileLogoutButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: palette.dangerSoft,
  },

  mobileLogoutText: {
    fontSize: 13,
    color: palette.danger,
    fontWeight: "800",
  },

  // SUMMARY

  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 24,
  },

  summaryCard: {
    flex: 1,
    minWidth: 150,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 13,
    padding: 18,
  },

  summaryLabel: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
    marginBottom: 10,
  },

  summaryValue: {
    color: palette.text,
    fontSize: 29,
    fontWeight: "900",
  },

  summaryNote: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 8,
  },

  // SECTIONS

  section: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 13,
    padding: 18,
    marginBottom: 20,
  },

  sectionTitle: {
    color: palette.text,
    fontSize: 21,
    fontWeight: "900",
  },

  sectionDescription: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 15,
  },

  inputLabel: {
    color: palette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 7,
    marginTop: 5,
  },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    minHeight: 43,
    marginBottom: 13,
  },

  searchIcon: {
    fontSize: 28,
    color: palette.muted,
    marginRight: 8,
  },

  searchInput: {
    flex: 1,
    minWidth: 0,
    color: palette.text,
    fontSize: 15,
    paddingVertical: 10,
    outlineStyle: "none",
  } as any,

  clearSearchText: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: "800",
    paddingHorizontal: 5,
  },

  dateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },

  dateField: {
    flex: 1,
    minWidth: 180,
  },

  input: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    backgroundColor: palette.surface,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: palette.text,
    marginBottom: 8,
  },

  filterButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 7,
  },

  primaryButton: {
    flex: 1,
    minWidth: 145,
    backgroundColor: palette.primary,
    borderRadius: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },

  secondaryButton: {
    flex: 1,
    minWidth: 145,
    backgroundColor: palette.surfaceAlt,
    borderRadius: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  secondaryButtonText: {
    color: palette.textSecondary,
    fontSize: 13,
    fontWeight: "800",
  },

  errorText: {
    color: palette.danger,
    fontSize: 13,
    marginBottom: 8,
  },

  // SALES LIST

  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },

  refreshButton: {
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.primarySoft,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 8,
  },

  refreshButtonText: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: "800",
  },

  resultCountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 15,
  },

  resultCount: {
    color: palette.muted,
    fontSize: 13,
  },

  activeSearchBadge: {
    color: palette.primary,
    backgroundColor: palette.primarySoft,
    overflow: "hidden",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: "800",
  },

  salesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  saleCard: {
    flexGrow: 1,
    flexBasis: 330,
    minWidth: 0,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 15,
  },

  saleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },

  saleTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },

  saleIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },

  saleIconText: {
    color: palette.primary,
    fontSize: 22,
    fontWeight: "900",
  },

  saleTitleText: {
    flex: 1,
    minWidth: 0,
  },

  saleId: {
    fontSize: 17,
    fontWeight: "900",
    color: palette.text,
  },

  saleDate: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 5,
  },

  amountContainer: {
    alignItems: "flex-end",
  },

  amountLabel: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 4,
  },

  saleAmount: {
    color: palette.primary,
    fontSize: 19,
    fontWeight: "900",
  },

  saleDivider: {
    height: 1,
    backgroundColor: palette.divider,
    marginVertical: 14,
  },

  saleInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },

  saleInfoLabel: {
    color: palette.muted,
    fontSize: 13,
  },

  saleInfoValue: {
    color: palette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },

  paymentBadge: {
    backgroundColor: palette.successSoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
  },

  paymentText: {
    color: palette.success,
    fontSize: 12,
    fontWeight: "800",
  },

  detailsButton: {
    backgroundColor: palette.primary,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 6,
  },

  detailsButtonActive: {
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.border,
  },

  detailsButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },

  detailsButtonTextActive: {
    color: palette.primary,
  },

  // SALE DETAILS

  detailsContainer: {
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    padding: 12,
    marginTop: 12,
  },

  detailsTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: palette.primary,
    marginBottom: 7,
  },

  detailsItem: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: palette.divider,
  },

  productRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  detailsProductName: {
    flex: 1,
    color: palette.text,
    fontSize: 13,
    fontWeight: "800",
  },

  detailsSubtotal: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: "900",
  },

  itemMeta: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 6,
  },

  loader: {
    marginVertical: 28,
  },

  emptyState: {
    alignItems: "center",
    paddingVertical: 30,
  },

  emptyIcon: {
    fontSize: 35,
    color: palette.primary,
    marginBottom: 10,
  },

  emptyTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "800",
  },

  emptyText: {
    color: palette.muted,
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
  },

  footerText: {
    textAlign: "center",
    color: palette.muted,
    fontSize: 12,
    paddingVertical: 8,
  },
  });
}