
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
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

type DailyReport = {
  date: string;
  total_sales: number;
  total_revenue: number;
};

type CustomerReport = {
  customer_id: number;
  customer_name: string;
  total_sales: number;
  total_amount: number;
};

type ProductReport = {
  product_id: number;
  product_name: string;
  total_quantity: number;
  total_amount: number;
};

type PaymentReport = {
  payment_method: string;
  total_sales: number;
  total_amount: number;
};

type ProfitReport = {
  total_revenue: number;
  total_cost: number;
  total_profit: number;
};

const NAV_ITEMS = [
  { label: "Dashboard", route: "/dashboard", icon: "▦" },
  { label: "Billing", route: "/billing", icon: "▤" },
  { label: "Products", route: "/products", icon: "□" },
  { label: "Customers", route: "/customers", icon: "♙" },
  { label: "Sales History", route: "/sales", icon: "↗" },
  { label: "Reports", route: "/reports", icon: "▥" },
] as const;

export default function Reports() {
  const { mode } = useThemeMode();
  const { showAlert } = useAppAlert();
  const showMessage = showAlert;
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const inAppShell = useAppShell();

  const [loading, setLoading] = useState(true);
  const [dailySales, setDailySales] = useState<DailyReport | null>(null);
  const [customerSales, setCustomerSales] = useState<CustomerReport[]>([]);
  const [productSales, setProductSales] = useState<ProductReport[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<PaymentReport[]>([]);
  const [profitReport, setProfitReport] = useState<ProfitReport | null>(null);
  const [error, setError] = useState("");
  const [userRole, setUserRole] = useState("staff");
  const [exportingCustomerId, setExportingCustomerId] = useState<number | null>(null);
  const [exportingReport, setExportingReport] = useState(false);

  const getToken = async () => {
    if (Platform.OS === "web") {
      return localStorage.getItem("access_token");
    }

    return SecureStore.getItemAsync("access_token");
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

  const loadReports = async () => {
    try {
      setLoading(true);
      setError("");

      const token = await getToken();

      if (!token) {
        router.replace("/");
        return;
      }

      const endpoints = [
        "/reports/daily-sales",
        "/reports/customer-sales",
        "/reports/product-sales",
        "/reports/payment-summary",
        "/reports/profit",
      ];

      const responses = await Promise.all(
        endpoints.map((endpoint) =>
          fetch(`${API_URL}${endpoint}`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          })
        )
      );

      const results = await Promise.all(
        responses.map(async (response) => {
          const data = await response.json();

          if (response.status === 401) {
            throw new Error("Session expired. Please log in again.");
          }

          if (!response.ok) {
            throw new Error(data.detail || "Failed to load reports.");
          }

          return data;
        })
      );

      setDailySales(results[0]);
      setCustomerSales(Array.isArray(results[1]) ? results[1] : []);
      setProductSales(Array.isArray(results[2]) ? results[2] : []);
      setPaymentSummary(Array.isArray(results[3]) ? results[3] : []);
      setProfitReport(results[4]);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load reports.";

      setError(message);

      if (message.toLowerCase().includes("session expired")) {
        showMessage("Session expired", "Please log in again.");
        router.replace("/");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (Platform.OS === "web") {
      setUserRole(localStorage.getItem("user_role") || "staff");
    } else {
      SecureStore.getItemAsync("user_role").then((role) => {
        setUserRole(role || "staff");
      });
    }

    loadReports();
  }, []);

  const money = (value: number | string | null | undefined) =>
    `₹${Number(value ?? 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const downloadCustomerStatement = async (customer: CustomerReport) => {
    try {
      setExportingCustomerId(customer.customer_id);
      const token = await getToken();
      if (!token) throw new Error("Please log in again.");

      const response = await fetch(`${API_URL}/customers/${customer.customer_id}/statement`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to load this customer's sales.");

      const customerBills = Array.isArray(data.sales) ? data.sales : [];
      const customerInfo = data.customer || {};
      const seller = data.seller || {};
      const billRows = customerBills.map((sale: any, index: number) => `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(sale.invoice_number || `INV-${sale.sale_id ?? sale.id ?? "N/A"}`)}</td>
          <td>${escapeHtml(sale.sale_date ? new Date(sale.sale_date).toLocaleString() : "N/A")}</td>
          <td>${escapeHtml(sale.payment_method || "N/A")}</td>
          <td class="right">${formatPdfMoney(sale.total_amount ?? sale.total ?? 0)}</td>
        </tr>`).join("");
      const billDetails = customerBills.map((sale: any) => {
        const items = Array.isArray(sale.items) ? sale.items : [];
        const itemRows = items.map((item: any) => `
          <tr>
            <td>${escapeHtml(item.product_name || "—")}</td>
            <td class="right">${escapeHtml(item.quantity ?? 0)}</td>
            <td class="right">${formatPdfMoney(item.price)}</td>
            <td class="right">${formatPdfMoney(item.line_total ?? item.subtotal)}</td>
          </tr>`).join("");
        return `
          <section class="bill-detail">
            <h2>Invoice ${escapeHtml(sale.invoice_number || `INV-${sale.sale_id}`)}</h2>
            <p>Date: ${escapeHtml(sale.sale_date ? new Date(sale.sale_date).toLocaleString() : "—")} · Payment: ${escapeHtml(sale.payment_method || "—")}</p>
            <p>Bill to: ${escapeHtml(sale.customer?.customer_name || customerInfo.customer_name || "Walk-in Customer")} · Address: ${escapeHtml(sale.customer?.address || customerInfo.address || "—")}</p>
            <table>
              <thead><tr><th>Product</th><th>Quantity</th><th>Unit Price</th><th>Amount</th></tr></thead>
              <tbody>${itemRows || '<tr><td colspan="4">No item details</td></tr>'}</tbody>
            </table>
            <p class="bill-total">Invoice total: ${formatPdfMoney(sale.total_amount)}</p>
          </section>`;
      }).join("");

      const html = `
        <style>
          @page { size: A4 portrait; margin: 16mm; }
          .statement-header { display: flex; justify-content: space-between; gap: 20px; }
          .bill-detail { page-break-inside: avoid; margin-top: 24px; }
          .bill-detail table { font-size: 9px; }
          .bill-total { text-align: right; font-weight: bold; }
          .right { text-align: right; }
        </style>
        <div class="brand">SHOPBILLING · MANAGEMENT SYSTEM</div>
        <h1>Customer Statement</h1><p>Customer account and individual invoice details</p>
        <div class="statement-header">
          <div>
            <strong>${escapeHtml(seller.name || "Seller details not configured")}</strong>
            <p>${escapeHtml(seller.address || "Seller address not configured")}</p>
            <p>Seller GSTIN: ${escapeHtml(seller.gstin || "Not configured")}</p>
            <p>${escapeHtml([seller.phone, seller.email].filter(Boolean).join(" · ") || "")}</p>
          </div>
        </div>
        <div class="meta">
          <div><div class="label">Customer</div><div class="value">${escapeHtml(customerInfo.customer_name || customer.customer_name)}</div></div>
          <div><div class="label">Customer ID</div><div class="value">#${escapeHtml(customerInfo.customer_id || customer.customer_id)}</div></div>
          <div><div class="label">Phone</div><div class="value">${escapeHtml(customerInfo.phone || "—")}</div></div>
          <div><div class="label">Address</div><div class="value">${escapeHtml(customerInfo.address || "—")}</div></div>
          <div><div class="label">GSTIN</div><div class="value">${escapeHtml(customerInfo.gstin || "Unregistered")}</div></div>
          <div><div class="label">Total bills</div><div class="value">${escapeHtml(customer.total_sales)}</div></div>
          <div><div class="label">Total purchases</div><div class="value">${formatPdfMoney(customer.total_amount)}</div></div>
        </div>
        <h2>Sales history</h2>
        <table><thead><tr><th>#</th><th>Invoice</th><th>Date</th><th>Payment</th><th class="right">Amount</th></tr></thead>
        <tbody>${billRows || '<tr><td colspan="5">No individual sale records were returned.</td></tr>'}</tbody></table>
        <h2>Individual bill details</h2>
        ${billDetails || "<p>No bills are available for this customer.</p>"}
        <div class="total"><div class="label">Customer total</div><strong>${formatPdfMoney(customer.total_amount)}</strong></div>
        <p class="note">Generated from the ShopBilling customer report.</p>`;

      await downloadPdf(`Customer-${customer.customer_id}-Statement`, html);
    } catch (err) {
      showMessage("PDF Export Failed", err instanceof Error ? err.message : "Unable to create customer PDF.");
    } finally {
      setExportingCustomerId(null);
    }
  };

  const downloadBusinessReport = async () => {
    try {
      setExportingReport(true);
      const token = await getToken();
      if (!token) throw new Error("Please log in again.");
      const taxResponse = await fetch(`${API_URL}/reports/tax-sales`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const taxData = await taxResponse.json();
      if (!taxResponse.ok) {
        throw new Error(taxData.detail || "Unable to load GST sales details.");
      }
      const seller = taxData.seller || {};
      const taxSales = Array.isArray(taxData.sales) ? taxData.sales : [];
      const taxItems = taxSales.flatMap((sale: any) =>
        (Array.isArray(sale.items) ? sale.items : []).map((item: any) => ({ sale, item }))
      );
      const salesRows = taxItems.map(({ sale, item }: any) => `
        <tr>
          <td>${escapeHtml(sale.invoice_number || `INV-${sale.sale_id}`)}</td>
          <td>${escapeHtml(sale.sale_date ? new Date(sale.sale_date).toLocaleDateString() : "—")}</td>
          <td>${escapeHtml(sale.customer?.customer_name || "Walk-in")}</td>
          <td>${escapeHtml(sale.customer?.address || "—")}</td>
          <td>${escapeHtml(item.product_name || "—")}</td>
          <td class="right">${escapeHtml(item.quantity ?? 0)}</td>
          <td class="right">${formatPdfMoney(item.price)}</td>
          <td class="right">${formatPdfMoney(item.line_total ?? item.subtotal)}</td>
        </tr>`).join("");
      const customerRows = customerSales.map((item) => `<tr><td>${escapeHtml(item.customer_name)}</td><td class="right">${escapeHtml(item.total_sales)}</td><td class="right">${formatPdfMoney(item.total_amount)}</td></tr>`).join("");
      const productRows = productSales.map((item) => `<tr><td>${escapeHtml(item.product_name)}</td><td class="right">${escapeHtml(item.total_quantity)}</td><td class="right">${formatPdfMoney(item.total_amount)}</td></tr>`).join("");
      const paymentRows = paymentSummary.map((item) => `<tr><td>${escapeHtml(item.payment_method)}</td><td class="right">${escapeHtml(item.total_sales)}</td><td class="right">${formatPdfMoney(item.total_amount)}</td></tr>`).join("");
      const html = `
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          .right { text-align: right; }
          .sales-details { table-layout: fixed; font-size: 9px; }
          .sales-details th, .sales-details td { padding: 6px; overflow-wrap: anywhere; }
          .sales-details th:nth-child(1) { width: 11%; }
          .sales-details th:nth-child(2) { width: 10%; }
          .sales-details th:nth-child(3) { width: 14%; }
          .sales-details th:nth-child(4) { width: 23%; }
          .sales-details th:nth-child(5) { width: 16%; }
          .sales-details th:nth-child(6) { width: 8%; }
          .sales-details th:nth-child(7), .sales-details th:nth-child(8) { width: 9%; }
        </style>
        <div class="brand">SHOPBILLING · MANAGEMENT SYSTEM</div>
        <h1>Business Report</h1><p>Generated on ${escapeHtml(new Date().toLocaleString())}</p>
        <p><strong>${escapeHtml(seller.name || "Seller details not configured")}</strong> · ${escapeHtml(seller.address || "Seller address not configured")}</p>
        <p>GSTIN: ${escapeHtml(seller.gstin || "Not configured")}</p>
        <div class="meta">
          <div><div class="label">Today's bills</div><div class="value">${escapeHtml(dailySales?.total_sales ?? 0)}</div></div>
          <div><div class="label">Today's revenue</div><div class="value">${formatPdfMoney(dailySales?.total_revenue)}</div></div>
          <div><div class="label">Total revenue</div><div class="value">${formatPdfMoney(profitReport?.total_revenue)}</div></div>
          <div><div class="label">Total cost</div><div class="value">${formatPdfMoney(profitReport?.total_cost)}</div></div>
          <div><div class="label">Total profit</div><div class="value">${formatPdfMoney(profitReport?.total_profit)}</div></div>
        </div>
        <h2>Sales Details</h2>
        <table class="sales-details"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Address</th><th>Product</th><th>Quantity</th><th>Unit Price</th><th class="right">Amount</th></tr></thead>
          <tbody>${salesRows || '<tr><td colspan="8">No sales data</td></tr>'}</tbody></table>
        <h2>Customer Performance</h2><table><thead><tr><th>Customer</th><th class="right">Bills</th><th class="right">Purchases</th></tr></thead><tbody>${customerRows || '<tr><td colspan="3">No customer data</td></tr>'}</tbody></table>
        <h2>Product Performance</h2><table><thead><tr><th>Product</th><th class="right">Units sold</th><th class="right">Revenue</th></tr></thead><tbody>${productRows || '<tr><td colspan="3">No product data</td></tr>'}</tbody></table>
        <h2>Payment Summary</h2><table><thead><tr><th>Payment method</th><th class="right">Bills</th><th class="right">Amount</th></tr></thead><tbody>${paymentRows || '<tr><td colspan="3">No payment data</td></tr>'}</tbody></table>
        <p class="note">This report is generated from the ShopBilling database.</p>`;
      await downloadPdf("ShopBilling-Business-Report", html);
    } catch (err) {
      showMessage("PDF Export Failed", err instanceof Error ? err.message : "Unable to create report PDF.");
    } finally {
      setExportingReport(false);
    }
  };

  const maxProductRevenue = Math.max(
    1,
    ...productSales.map((item) => Number(item.total_amount) || 0)
  );

  const maxCustomerRevenue = Math.max(
    1,
    ...customerSales.map((item) => Number(item.total_amount) || 0)
  );

  const maxPaymentRevenue = Math.max(
    1,
    ...paymentSummary.map((item) => Number(item.total_amount) || 0)
  );

  const renderReportRows = (
    rows: any[],
    type: "payment" | "product" | "customer",
    maxRevenue: number
  ) => {
    if (rows.length === 0) {
      return <Text style={styles.emptyText}>No data available yet.</Text>;
    }

    return rows.map((item) => {
      const key =
        type === "payment"
          ? item.payment_method
          : type === "product"
            ? item.product_id
            : item.customer_id;

      const name =
        type === "payment"
          ? item.payment_method
          : type === "product"
            ? item.product_name
            : item.customer_name;

      const amount = Number(item.total_amount) || 0;
      const percentage = Math.min(100, (amount / maxRevenue) * 100);

      return (
        <View key={key} style={styles.reportRow}>
          <View style={styles.rowHeader}>
            <Text style={styles.itemName}>{name}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={styles.itemAmount}>{money(amount)}</Text>
              {type === "customer" && (
                <TouchableOpacity
                  style={styles.customerPdfButton}
                  onPress={() => downloadCustomerStatement(item as CustomerReport)}
                  disabled={exportingCustomerId === Number(item.customer_id)}
                >
                  <Text style={styles.customerPdfButtonText}>
                    {exportingCustomerId === Number(item.customer_id) ? "Preparing..." : "↓ PDF"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.barBackground}>
            <View
              style={[
                styles.barFill,
                { width: `${percentage}%` },
              ]}
            />
          </View>

          <Text style={styles.itemMeta}>
            {type === "payment"
              ? `${item.total_sales} bill(s)`
              : type === "product"
                ? `${item.total_quantity} unit(s) sold`
                : `${item.total_sales} bill(s)`}
          </Text>
        </View>
      );
    });
  };

  return (
    <View style={styles.appContainer}>
      {/* DESKTOP SIDEBAR */}
      {isDesktop && !inAppShell && (
        <View style={styles.sidebar}>
          <View style={styles.brandContainer}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>S</Text>
            </View>

            <View>
              <Text style={styles.brandName}>ShopBilling</Text>
              <Text style={styles.brandSubtitle}>MANAGEMENT SYSTEM</Text>
            </View>
          </View>

          <Text style={styles.menuLabel}>MAIN MENU</Text>
          <ScrollView style={styles.sidebarMenuScroll} contentContainerStyle={styles.sidebarMenuContent} showsVerticalScrollIndicator nestedScrollEnabled>
          {NAV_ITEMS.map((item) => {
            const active = item.route === "/reports";

            return (
              <TouchableOpacity
                key={item.route}
                style={[
                  styles.navItem,
                  active && styles.navItemActive,
                ]}
                onPress={() => router.push(item.route as any)}
              >
                <Text
                  style={[
                    styles.navIcon,
                    active && styles.navTextActive,
                  ]}
                >
                  {item.icon}
                </Text>

                <Text
                  style={[
                    styles.navText,
                    active && styles.navTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          </ScrollView>

          <View style={styles.sidebarBottom}>
            <Text style={styles.sidebarTagline}>
              Manage your shop with ease.
            </Text>
            <Text style={styles.roleText}>
              Role: {userRole}
            </Text>

            <TouchableOpacity
              style={styles.logoutButton}
              onPress={logout}
            >
              <Text style={styles.logoutText}>↪  Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* MAIN AREA */}
      <View style={styles.mainArea}>
        {/* MOBILE NAVIGATION */}
        {!isDesktop && !inAppShell && (
          <View style={styles.mobileNavWrapper}>
            <View style={styles.mobileBrand}>
              <View style={styles.brandIcon}>
                <Text style={styles.brandIconText}>S</Text>
              </View>
              <View>
                <Text style={styles.brandName}>ShopBilling</Text>
                <Text style={styles.brandSubtitle}>MANAGEMENT SYSTEM</Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.mobileNav}
            >
              {NAV_ITEMS.map((item) => {
                const active = item.route === "/reports";

                return (
                  <TouchableOpacity
                    key={item.route}
                    style={[
                      styles.mobileNavItem,
                      active && styles.mobileNavItemActive,
                    ]}
                    onPress={() => router.push(item.route as any)}
                  >
                    <Text
                      style={[
                        styles.mobileNavText,
                        active && styles.navTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                style={styles.mobileLogout}
                onPress={logout}
              >
                <Text style={styles.mobileLogoutText}>Logout</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.contentContainer}
        >
          {/* PAGE HEADER */}
          <View style={styles.pageHeader}>
            <View style={styles.headerTextContainer}>
              <Text style={styles.eyebrow}>BUSINESS INSIGHTS</Text>
              <Text style={styles.title}>Reports</Text>
              <Text style={styles.subtitle}>
                Monitor sales, profit, payments, and customer performance.
              </Text>
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
              <TouchableOpacity
                style={styles.pdfReportButton}
                onPress={downloadBusinessReport}
                disabled={loading || exportingReport || !!error}
              >
                <Text style={styles.pdfReportButtonText}>
                  {exportingReport ? "Preparing PDF..." : "↓  Download PDF"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={loadReports}
                disabled={loading}
              >
                <Text style={styles.refreshButtonText}>
                  {loading ? "Loading..." : "↻  Refresh"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={palette.primary} />
              <Text style={styles.loadingText}>
                Loading business reports...
              </Text>
            </View>
          ) : error !== "" ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorTitle}>Unable to load reports</Text>
              <Text style={styles.errorText}>{error}</Text>

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={loadReports}
              >
                <Text style={styles.primaryButtonText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* TODAY'S OVERVIEW */}
              <Text style={styles.sectionHeading}>Today's Overview</Text>

              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Text style={styles.statLabel}>TODAY'S BILLS</Text>
                  <Text style={styles.statValue}>
                    {dailySales?.total_sales ?? 0}
                  </Text>
                  <Text style={styles.statFootnote}>
                    {dailySales?.date ?? "Today"}
                  </Text>
                </View>

                <View style={styles.statCard}>
                  <Text style={styles.statLabel}>TODAY'S REVENUE</Text>
                  <Text style={styles.statValue}>
                    {money(dailySales?.total_revenue)}
                  </Text>
                  <Text style={styles.statFootnote}>
                    Sales collected today
                  </Text>
                </View>
              </View>

              {/* PROFIT OVERVIEW */}
              <Text style={styles.sectionHeading}>
                Overall Profit Overview
              </Text>

              <View style={styles.statsGrid}>
                <View style={styles.profitCard}>
                  <Text style={styles.statLabel}>TOTAL REVENUE</Text>
                  <Text style={styles.profitValue}>
                    {money(profitReport?.total_revenue)}
                  </Text>
                </View>

                <View style={styles.costCard}>
                  <Text style={styles.statLabel}>TOTAL COST</Text>
                  <Text style={styles.costValue}>
                    {money(profitReport?.total_cost)}
                  </Text>
                </View>

                <View style={styles.profitCard}>
                  <Text style={styles.statLabel}>TOTAL PROFIT</Text>
                  <Text style={styles.profitValue}>
                    {money(profitReport?.total_profit)}
                  </Text>
                </View>
              </View>

              {/* PAYMENT SUMMARY */}
              <Text style={styles.sectionHeading}>Payment Summary</Text>
              <View style={styles.card}>
                {renderReportRows(
                  paymentSummary,
                  "payment",
                  maxPaymentRevenue
                )}
              </View>

              {/* PRODUCT PERFORMANCE */}
              <Text style={styles.sectionHeading}>Product Performance</Text>
              <View style={styles.card}>
                {renderReportRows(
                  productSales,
                  "product",
                  maxProductRevenue
                )}
              </View>

              {/* TOP CUSTOMERS */}
              <Text style={styles.sectionHeading}>Top Customers</Text>
              <View style={styles.card}>
                {renderReportRows(
                  customerSales,
                  "customer",
                  maxCustomerRevenue
                )}
              </View>

              <Text style={styles.footerNote}>
                Reports are calculated from the data stored in your billing
                database. Today's figures use today's date; profit and
                performance summaries cover the records returned by their APIs.
              </Text>
            </>
          )}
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

  sidebar: {
    width: 240,
    height: "100vh" as any,
    flexShrink: 0,
    backgroundColor: palette.sidebar,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    paddingHorizontal: 14,
    paddingTop: 24,
    paddingBottom: 16,
    overflow: "hidden",
  },
  sidebarMenuScroll: { flex: 1, minHeight: 0 },
  sidebarMenuContent: { paddingBottom: 16 },

  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 6,
    paddingBottom: 26,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    marginBottom: 24,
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
    fontSize: 24,
    fontWeight: "900",
  },

  brandName: {
    fontSize: 20,
    fontWeight: "900",
    color: palette.sidebarText,
  },

  brandSubtitle: {
    fontSize: 10,
    letterSpacing: 1,
    color: palette.sidebarMuted,
    marginTop: 3,
  },

  menuLabel: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    color: palette.sidebarMuted,
    marginHorizontal: 10,
    marginBottom: 12,
  },

  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 5,
  },

  navItemActive: {
    backgroundColor: palette.sidebarActive,
  },

  navIcon: {
    width: 17,
    textAlign: "center",
    fontSize: 21,
    color: palette.sidebarMuted,
  },

  navText: {
    fontSize: 15,
    color: palette.sidebarMuted,
    fontWeight: "600",
  },

  navTextActive: {
    color: palette.sidebarText,
    fontWeight: "800",
  },

  sidebarBottom: {
    marginTop: "auto",
    paddingHorizontal: 6,
    paddingTop: 18,
  },

  sidebarTagline: {
    fontSize: 13,
    color: palette.sidebarMuted,
    marginBottom: 14,
  },

  roleText: {
    fontSize: 13,
    color: palette.sidebarMuted,
    marginBottom: 12,
    textTransform: "capitalize",
  },

  logoutButton: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },

  logoutText: {
    color: palette.danger,
    fontSize: 15,
    fontWeight: "800",
  },

  mainArea: {
    flex: 1,
    minWidth: 0,
  },

  mobileNavWrapper: {
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    paddingTop: 12,
    paddingBottom: 10,
  },

  mobileBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },

  mobileNav: {
    paddingHorizontal: 12,
    alignItems: "center",
    gap: 6,
  },

  mobileNavItem: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: palette.surfaceAlt,
  },

  mobileNavItemActive: {
    backgroundColor: palette.primarySoft,
  },

  mobileNavText: {
    fontSize: 15,
    color: palette.muted,
    fontWeight: "600",
  },

  mobileLogout: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: palette.dangerSoft,
  },

  mobileLogoutText: {
    fontSize: 15,
    color: palette.danger,
    fontWeight: "800",
  },

  container: {
    flex: 1,
    backgroundColor: palette.background,
  },

  contentContainer: {
    width: "100%",
    maxWidth: 1500,
    alignSelf: "center",
    padding: 24,
    paddingBottom: 45,
  },

  pageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 24,
  },

  headerTextContainer: {
    flex: 1,
    minWidth: 220,
  },

  eyebrow: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.5,
    color: palette.primary,
    marginBottom: 7,
  },

  title: {
    fontSize: 36,
    fontWeight: "900",
    color: palette.text,
  },

  subtitle: {
    fontSize: 17,
    color: palette.muted,
    marginTop: 6,
    lineHeight: 24,
  },

  refreshButton: {
    backgroundColor: palette.primary,
    paddingHorizontal: 17,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },

  refreshButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
  },

  sectionHeading: {
    fontSize: 21,
    fontWeight: "900",
    color: palette.text,
    marginTop: 8,
    marginBottom: 13,
  },

  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    marginBottom: 19,
  },

  statCard: {
    flexGrow: 1,
    flexBasis: 220,
    minWidth: 0,
    minHeight: 125,
    justifyContent: "center",
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    padding: 19,
  },

  statLabel: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.7,
    color: palette.muted,
    marginBottom: 11,
  },

  statValue: {
    fontSize: 31,
    fontWeight: "900",
    color: palette.primary,
  },

  statFootnote: {
    fontSize: 13,
    color: palette.muted,
    marginTop: 8,
  },

  profitCard: {
    flexGrow: 1,
    flexBasis: 200,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    padding: 18,
  },

  costCard: {
    flexGrow: 1,
    flexBasis: 200,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    padding: 18,
  },

  profitValue: {
    fontSize: 27,
    fontWeight: "900",
    color: palette.success,
  },

  costValue: {
    fontSize: 27,
    fontWeight: "900",
    color: palette.warning,
  },

  card: {
    backgroundColor: palette.surface,
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 20,
  },

  reportRow: {
    marginBottom: 21,
  },

  rowHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 10,
  },

  itemName: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: palette.text,
  },

  itemAmount: {
    fontSize: 17,
    fontWeight: "900",
    color: palette.primary,
  },

  barBackground: {
    height: 8,
    borderRadius: 10,
    backgroundColor: palette.divider,
    overflow: "hidden",
  },

  barFill: {
    height: "100%",
    borderRadius: 10,
    backgroundColor: palette.primary,
  },

  itemMeta: {
    fontSize: 13,
    color: palette.muted,
    marginTop: 7,
  },

  emptyText: {
    fontSize: 17,
    color: palette.muted,
    textAlign: "center",
    paddingVertical: 18,
  },

  loadingCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    padding: 40,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingText: {
    marginTop: 12,
    color: palette.muted,
    fontSize: 17,
  },

  errorCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.danger,
    borderRadius: 14,
    padding: 20,
  },

  errorTitle: {
    color: palette.danger,
    fontSize: 20,
    fontWeight: "900",
    marginBottom: 8,
  },

  errorText: {
    color: palette.danger,
    fontSize: 17,
    marginBottom: 15,
  },

  primaryButton: {
    backgroundColor: palette.primary,
    padding: 12,
    borderRadius: 9,
    alignItems: "center",
  },

  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 15,
  },

  pdfReportButton: {
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  pdfReportButtonText: {
    color: palette.primary,
    fontSize: 15,
    fontWeight: "800",
  },
  customerPdfButton: {
    backgroundColor: palette.primarySoft,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },
  customerPdfButtonText: {
    color: palette.primary,
    fontSize: 12,
    fontWeight: "800",
  },

  footerNote: {
    fontSize: 13,
    lineHeight: 22,
    color: palette.muted,
    marginTop: 2,
  },
  });
}
