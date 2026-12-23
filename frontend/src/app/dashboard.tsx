
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  SafeAreaView,
} from "react-native";
import { useCallback, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { API_URL } from "../constants/api";
import { router, useFocusEffect, usePathname } from "expo-router";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppShell } from "@/components/app-shell";

type DashboardData = {
  total_sales: number;
  total_revenue: number;
  total_customers: number;
  total_products: number;
};

type Sale = {
  sale_id: number;
  customer_id: number | null;
  total_amount: number;
  payment_method: string;
  sale_date: string;
};

type LowStockProduct = {
  product_id: number;
  product_name: string;
  stock: number;
  low_stock_threshold: number;
  price: number;
};

type MonthlySales = {
  period: string;
  label: string;
  amount: number;
  count: number;
};

type ChartMetric = "revenue" | "bills";

const navigationItems = [
  { title: "Dashboard", icon: "▦", path: "/dashboard" },
  { title: "Billing", icon: "▤", path: "/billing" },
  { title: "Products", icon: "□", path: "/products" },
  { title: "Customers", icon: "♙", path: "/customers" },
  { title: "Sales History", icon: "↗", path: "/sales" },
  { title: "Reports", icon: "▥", path: "/reports" },
];

type DashboardPalette = {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  muted: string;
  subtle: string;
  border: string;
  divider: string;
  sidebar: string;
  sidebarText: string;
  sidebarMuted: string;
  sidebarActive: string;
  accent: string;
  dangerSurface: string;
  dangerBorder: string;
  dangerText: string;
  warningSurface: string;
  warningText: string;
};

const lightPalette: DashboardPalette = {
  background: "#fff5eb",
  surface: "#fffaf5",
  surfaceAlt: "#fff1e3",
  text: "#2b211b",
  muted: "#6f6259",
  subtle: "#91847b",
  border: "#f0dfce",
  divider: "#f4e7da",
  sidebar: "#21160f",
  sidebarText: "#fff8f2",
  sidebarMuted: "#c4b1a2",
  sidebarActive: "#3a271b",
  accent: "#c84b00",
  dangerSurface: "#fef2f2",
  dangerBorder: "#fecaca",
  dangerText: "#b91c1c",
  warningSurface: "#fff0e3",
  warningText: "#a63e00",
};

const darkPalette: DashboardPalette = {
  background: "#17110d",
  surface: "#211812",
  surfaceAlt: "#2a1f18",
  text: "#f7eee7",
  muted: "#c8b7aa",
  subtle: "#ad9a8b",
  border: "#3c2d23",
  divider: "#34271f",
  sidebar: "#1b120d",
  sidebarText: "#fff8f2",
  sidebarMuted: "#c4b1a2",
  sidebarActive: "#3d281b",
  accent: "#c84b00",
  dangerSurface: "#3a2024",
  dangerBorder: "#623238",
  dangerText: "#fca5a5",
  warningSurface: "#452817",
  warningText: "#ffb477",
};

export default function DashboardScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const inAppShell = useAppShell();
  const pathname = usePathname();
  const { mode, toggleMode } = useThemeMode();
  const isDark = mode === "dark";
  const palette = isDark ? darkPalette : lightPalette;
  const styles = createDashboardStyles(palette);

  const [dashboard, setDashboard] = useState<DashboardData>({
    total_sales: 0,
    total_revenue: 0,
    total_customers: 0,
    total_products: 0,
  });
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [monthlySales, setMonthlySales] = useState<MonthlySales[]>([]);
  const [chartMetric, setChartMetric] = useState<ChartMetric>("revenue");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const getToken = async () => {
    if (Platform.OS === "web") {
      return localStorage.getItem("access_token");
    }
    return SecureStore.getItemAsync("access_token");
  };

  const loadDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      const token = await getToken();
      if (!token) {
        router.replace("/");
        return;
      }

      const headers = { Authorization: `Bearer ${token}` };
      const [dashboardResponse, salesResponse, stockResponse] = await Promise.all([
        fetch(`${API_URL}/dashboard`, { headers }),
        fetch(`${API_URL}/sales`, { headers }),
        fetch(`${API_URL}/products/low-stock`, { headers }),
      ]);

      if (
        dashboardResponse.status === 401 ||
        salesResponse.status === 401 ||
        stockResponse.status === 401
      ) {
        setError("Your session has expired. Please log in again.");
        router.replace("/");
        return;
      }

      const [dashboardData, salesData, stockData] = await Promise.all([
        dashboardResponse.json(),
        salesResponse.json(),
        stockResponse.json(),
      ]);

      if (!dashboardResponse.ok) {
        throw new Error(dashboardData.detail || "Unable to load dashboard data.");
      }
      if (!salesResponse.ok) {
        throw new Error(salesData.detail || "Unable to load recent bills.");
      }
      if (!stockResponse.ok) {
        throw new Error(stockData.detail || "Unable to load stock alerts.");
      }

      setDashboard({
        total_sales: Number(dashboardData.total_sales ?? 0),
        total_revenue: Number(dashboardData.total_revenue ?? 0),
        total_customers: Number(dashboardData.total_customers ?? 0),
        total_products: Number(dashboardData.total_products ?? 0),
      });
      const sales = Array.isArray(salesData) ? salesData as Sale[] : [];
      setRecentSales(sales.slice(0, 5));
      const currentMonth = new Date();
      const monthBuckets = Array.from({ length: 6 }, (_, index) => {
        const month = new Date(
          currentMonth.getFullYear(),
          currentMonth.getMonth() - (5 - index),
          1
        );
        const monthSales = sales.filter((sale) => {
          const date = new Date(sale.sale_date);
          return (
            !Number.isNaN(date.getTime()) &&
            date.getFullYear() === month.getFullYear() &&
            date.getMonth() === month.getMonth()
          );
        });

        return {
          period: `${month.getFullYear()}-${month.getMonth()}`,
          label: month.toLocaleDateString("en-IN", { month: "short" }),
          amount: monthSales.reduce(
            (total, sale) => total + Number(sale.total_amount || 0),
            0
          ),
          count: monthSales.length,
        };
      });
      setMonthlySales(monthBuckets);
      setLowStockProducts(Array.isArray(stockData) ? stockData.slice(0, 5) : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to connect to the server."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard])
  );

  const handleLogout = async () => {
    if (Platform.OS === "web") {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user_role");
    } else {
      await SecureStore.deleteItemAsync("access_token");
      await SecureStore.deleteItemAsync("user_role");
    }
    router.replace("/");
  };

  const navigateTo = (path: string) => {
    if (pathname !== path) {
      router.push(path as never);
    }
  };

  const money = (amount: number) =>
    `₹${Number(amount ?? 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const stats = [
    {
      title: "Total Sales",
      value: dashboard.total_sales.toLocaleString("en-IN"),
      note: "Bills recorded",
      icon: "▤",
      color: palette.accent,
      path: "/sales",
    },
    {
      title: "Total Revenue",
      value: money(dashboard.total_revenue),
      note: "Revenue recorded",
      icon: "₹",
      color: palette.accent,
      path: "/reports",
    },
    {
      title: "Customers",
      value: dashboard.total_customers.toLocaleString("en-IN"),
      note: "Customer records",
      icon: "♙",
      color: palette.accent,
      path: "/customers",
    },
    {
      title: "Products",
      value: dashboard.total_products.toLocaleString("en-IN"),
      note: "Product records",
      icon: "□",
      color: palette.accent,
      path: "/products",
    },
  ];
  const selectedChartMonth = monthlySales.find(
    (month) => month.period === selectedMonth
  );
  const chartValue = (month: MonthlySales) =>
    chartMetric === "revenue" ? month.amount : month.count;
  const formatBillCount = (count: number) =>
    `${count} ${count === 1 ? "bill" : "bills"}`;
  const maxChartValue = Math.max(...monthlySales.map(chartValue), 1);
  const formatChartValue = (month: MonthlySales) => {
    if (chartMetric === "bills") return String(month.count);
    if (month.amount <= 0) return "—";
    return month.amount >= 1000
      ? `₹${(month.amount / 1000).toFixed(1)}k`
      : `₹${Math.round(month.amount)}`;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={palette.accent} />
        <Text style={styles.loadingText}>Loading your dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.appContainer}>
      {isDesktop && !inAppShell && (
        <View style={styles.sidebar}>
          <TouchableOpacity
            style={styles.brand}
            onPress={() => navigateTo("/dashboard")}
          >
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>S</Text>
            </View>
            <View style={styles.brandTextContainer}>
              <Text style={styles.brandTitle}>Shop Billing</Text>
              <Text style={styles.brandSubtitle}>Management System</Text>
            </View>
          </TouchableOpacity>

          <ScrollView style={styles.sidebarMenuScroll} contentContainerStyle={styles.sidebarMenuContent} showsVerticalScrollIndicator={true} nestedScrollEnabled>
            <Text style={styles.navSectionLabel}>WORKSPACE</Text>
            <View style={styles.sidebarNav}>
            {navigationItems.map((item) => {
              const active = pathname === item.path;
              return (
                <TouchableOpacity
                  key={item.path}
                  onPress={() => navigateTo(item.path)}
                  style={[styles.navItem, active && styles.navItemActive]}
                >
                  <Text style={[styles.navIcon, active && styles.navTextActive]}>
                    {item.icon}
                  </Text>
                  <Text style={[styles.navText, active && styles.navTextActive]}>
                    {item.title}
                  </Text>
                  {active && <View style={styles.activeIndicator} />}
                </TouchableOpacity>
              );
            })}
            </View>
          </ScrollView>

          <View style={styles.sidebarBottom}>
            <View style={styles.sidebarInfo}>
              <Text style={styles.sidebarInfoTitle}>Shop at a glance</Text>
              <Text style={styles.sidebarInfoText}>
                Keep track of your products, customers and sales.
              </Text>
            </View>
            <TouchableOpacity style={styles.sidebarLogout} onPress={handleLogout}>
              <Text style={styles.logoutIcon}>↪</Text>
              <Text style={styles.sidebarLogoutText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.mainArea}>
        {!isDesktop && !inAppShell && (
          <SafeAreaView style={styles.mobileSafeArea}>
            <View style={styles.mobileHeader}>
              <View>
                <Text style={styles.mobileBrand}>Shop Billing</Text>
                <Text style={styles.mobileSubtitle}>Management Dashboard</Text>
              </View>
              <TouchableOpacity style={styles.mobileLogout} onPress={handleLogout}>
                <Text style={styles.mobileLogoutText}>Log Out</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        )}

        {!isDesktop && !inAppShell && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.mobileNav}
            contentContainerStyle={styles.mobileNavContent}
          >
            {navigationItems.map((item) => {
              const active = pathname === item.path;
              return (
                <TouchableOpacity
                  key={item.path}
                  onPress={() => navigateTo(item.path)}
                  style={[
                    styles.mobileNavItem,
                    active && styles.mobileNavItemActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.mobileNavText,
                      active && styles.mobileNavTextActive,
                    ]}
                  >
                    {item.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={[
            styles.mainContent,
            !isDesktop && styles.mobileMainContent,
            isDesktop && styles.desktopMainContent,
          ]}
        >
          <View style={styles.pageHeader}>
            <View style={styles.pageHeading}>
              <Text style={styles.pageTitle}>
                {isDesktop ? "Dashboard" : "Business Overview"}
              </Text>
              <Text style={styles.pageSubtitle}>
                Here&apos;s what&apos;s happening in your shop.
              </Text>
            </View>
            {!inAppShell && (
              <TouchableOpacity style={styles.themeButton} onPress={toggleMode}>
                <Text style={styles.themeButtonText}>
                  {isDark ? "☀ Light mode" : "☾ Dark mode"}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.refreshButton}
              onPress={() => loadDashboard(true)}
              disabled={refreshing}
            >
              <Text style={styles.refreshButtonText}>
                {refreshing ? "Refreshing..." : "↻ Refresh"}
              </Text>
            </TouchableOpacity>
          </View>

          {error !== "" && (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => loadDashboard(true)}
              >
                <Text style={styles.retryButtonText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Business Overview</Text>
            <Text style={styles.sectionDescription}>Your key business numbers</Text>
          </View>

          <View style={[styles.statsGrid, isDesktop && styles.desktopStatsGrid]}>
            {stats.map((item) => (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${item.title}: ${item.value}. ${item.note}. Open details`}
                key={item.title}
                activeOpacity={0.88}
                onPress={() => navigateTo(item.path)}
                style={[
                  styles.statCard,
                  {
                    backgroundColor: palette.surfaceAlt,
                    borderColor: palette.border,
                  },
                  isDesktop && styles.desktopStatCard,
                ]}
              >
                <View style={styles.statTop}>
                  <View style={styles.statIconBox}>
                    <Text style={[styles.statIcon, { color: item.color }]}>
                      {item.icon}
                    </Text>
                  </View>
                  <View style={[styles.statDot, { backgroundColor: item.color }]} />
                </View>
                <Text style={styles.statLabel}>{item.title}</Text>
                <Text
                  style={[styles.statValue, { color: item.color }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {item.value}
                </Text>
                <Text style={styles.statNote}>{item.note}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.chartPanel}>
            <View style={styles.panelHeader}>
              <View style={styles.panelHeading}>
                <Text style={styles.panelTitle}>Sales Trend</Text>
                <Text style={styles.panelSubtitle}>
                  {chartMetric === "revenue"
                    ? "Revenue over the last six months"
                    : "Bills recorded over the last six months"}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.chartAction}
                onPress={() => navigateTo("/billing")}
              >
                <Text style={styles.chartActionText}>＋ New bill</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.chartControls}>
              <Text style={styles.chartSelection}>
                {selectedChartMonth
                  ? `${selectedChartMonth.label}: ${
                      chartMetric === "revenue"
                        ? money(selectedChartMonth.amount)
                        : formatBillCount(selectedChartMonth.count)
                    }`
                  : "Select a month to view its total"}
              </Text>
              <View style={styles.metricToggle}>
                {(["revenue", "bills"] as const).map((metric) => (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected: chartMetric === metric }}
                    key={metric}
                    onPress={() => setChartMetric(metric)}
                    style={[
                      styles.metricButton,
                      chartMetric === metric && styles.metricButtonActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.metricButtonText,
                        chartMetric === metric && styles.metricButtonTextActive,
                      ]}
                    >
                      {metric === "revenue" ? "Revenue" : "Bills"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.chartGrid}>
              {monthlySales.map((month) => {
                const value = chartValue(month);
                const barHeight = Math.max(4, (value / maxChartValue) * 100);
                const selected = month.period === selectedMonth;
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${month.label}: ${money(month.amount)} revenue, ${formatBillCount(month.count)}`}
                    activeOpacity={0.8}
                    key={month.period}
                    onPress={() => setSelectedMonth(month.period)}
                    style={[
                      styles.chartColumn,
                      selected && styles.chartColumnSelected,
                    ]}
                  >
                    <Text numberOfLines={1} style={styles.chartAmount}>
                      {formatChartValue(month)}
                    </Text>
                    <View style={styles.chartBarArea}>
                      <View
                        style={[
                          styles.chartBar,
                          { height: `${barHeight}%` },
                          selected && styles.chartBarSelected,
                        ]}
                      />
                    </View>
                    <Text style={styles.chartMonth}>{month.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.dataGrid, isDesktop && styles.desktopDataGrid]}>
            <View style={styles.dataPanel}>
              <View style={styles.panelHeader}>
                <View style={styles.panelHeading}>
                  <Text style={styles.panelTitle}>Recent Bills</Text>
                  <Text style={styles.panelSubtitle}>Your five latest sales</Text>
                </View>
                <TouchableOpacity onPress={() => navigateTo("/sales")}>
                  <Text style={styles.viewAll}>View all →</Text>
                </TouchableOpacity>
              </View>

              {recentSales.length === 0 ? (
                <Text style={styles.emptyText}>No bills found yet.</Text>
              ) : (
                recentSales.map((sale) => (
                  <View key={sale.sale_id} style={styles.saleRow}>
                    <View style={styles.saleIconBox}>
                      <Text style={styles.saleIcon}>▤</Text>
                    </View>
                    <View style={styles.saleDetails}>
                      <Text style={styles.saleTitle}>Bill #{sale.sale_id}</Text>
                      <Text style={styles.saleDate}>{formatDate(sale.sale_date)}</Text>
                      <Text style={styles.salePayment}>{sale.payment_method}</Text>
                    </View>
                    <Text style={styles.saleAmount}>{money(sale.total_amount)}</Text>
                  </View>
                ))
              )}
            </View>

            <View style={styles.dataPanel}>
              <View style={styles.panelHeader}>
                <View style={styles.panelHeading}>
                  <Text style={styles.panelTitle}>Low-Stock Alerts</Text>
                  <Text style={styles.panelSubtitle}>Products needing attention</Text>
                </View>
                <TouchableOpacity onPress={() => navigateTo("/products")}>
                  <Text style={styles.viewAll}>Products →</Text>
                </TouchableOpacity>
              </View>

              {lowStockProducts.length === 0 ? (
                <View style={styles.stockOkBox}>
                  <Text style={styles.stockOkIcon}>✓</Text>
                  <Text style={styles.stockOkText}>
                    All products are above their low-stock thresholds.
                  </Text>
                </View>
              ) : (
                lowStockProducts.map((product) => (
                  <View key={product.product_id} style={styles.stockRow}>
                    <View style={styles.stockProductInfo}>
                      <Text style={styles.stockProductName}>
                        {product.product_name}
                      </Text>
                      <Text style={styles.stockThreshold}>
                        Alert threshold: {product.low_stock_threshold} units
                      </Text>
                      <View style={styles.stockBarBackground}>
                        <View
                          style={[
                            styles.stockBarFill,
                            {
                              width: `${
                                product.low_stock_threshold > 0
                                  ? Math.min(
                                      100,
                                      (product.stock / product.low_stock_threshold) * 100
                                    )
                                  : 0
                              }%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                    <View style={styles.stockBadge}>
                      <Text style={styles.stockBadgeNumber}>{product.stock}</Text>
                      <Text style={styles.stockBadgeLabel}>left</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.reportBanner}
            activeOpacity={0.8}
            onPress={() => navigateTo("/reports")}
          >
            <View style={styles.reportBannerText}>
              <Text style={styles.reportBannerTitle}>Business Reports</Text>
              <Text style={styles.reportBannerDescription}>
                Review payment summaries, product performance and profit.
              </Text>
            </View>
            <Text style={styles.reportBannerArrow}>View Reports →</Text>
          </TouchableOpacity>

          <Text style={styles.footerText}>Shop Billing System • Dashboard</Text>
        </ScrollView>
      </View>
    </View>
  );
}

function createDashboardStyles(palette: DashboardPalette) {
  return StyleSheet.create({
  appContainer: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: palette.background,
  },
  sidebar: {
    width: 250,
    height: "100vh" as any,
    flexShrink: 0,
    backgroundColor: palette.sidebar,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 18,
    justifyContent: "flex-start",
    overflow: "hidden",
  },
  sidebarMenuScroll: { flex: 1, minHeight: 0 },
  sidebarMenuContent: { paddingBottom: 18 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 40,
    paddingHorizontal: 5,
  },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  brandIconText: { color: "#ffffff", fontSize: 29, fontWeight: "bold" },
  brandTextContainer: { flex: 1 },
  brandTitle: { fontSize: 21, fontWeight: "bold", color: palette.sidebarText },
  brandSubtitle: { fontSize: 13, color: palette.sidebarMuted, marginTop: 3 },
  navSectionLabel: {
    color: palette.sidebarMuted,
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 1.3,
    marginBottom: 12,
    marginLeft: 10,
  },
  sidebarNav: { gap: 7, flex: 1 },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 13,
    borderRadius: 10,
    gap: 12,
    position: "relative",
  },
  navItemActive: { backgroundColor: palette.sidebarActive },
  navIcon: { width: 23, textAlign: "center", fontSize: 27, color: palette.sidebarMuted },
  navText: { color: palette.sidebarMuted, fontSize: 18, fontWeight: "500" },
  navTextActive: { color: palette.sidebarText, fontWeight: "bold" },
  activeIndicator: {
    position: "absolute",
    right: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 3,
    backgroundColor: palette.accent,
  },
  sidebarBottom: { gap: 18 },
  sidebarInfo: {
    padding: 14,
    backgroundColor: palette.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
  },
  sidebarInfoTitle: { color: palette.sidebarText, fontSize: 17, fontWeight: "bold" },
  sidebarInfoText: {
    color: palette.sidebarMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  sidebarLogout: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 13,
    borderRadius: 10,
    backgroundColor: palette.dangerSurface,
  },
  logoutIcon: { fontSize: 25, color: palette.dangerText },
  sidebarLogoutText: { color: palette.dangerText, fontSize: 18, fontWeight: "bold" },
  mainArea: { flex: 1, minWidth: 0 },
  mobileSafeArea: { backgroundColor: palette.surface },
  mainScroll: { flex: 1 },
  mainContent: { width: "100%", padding: 24, paddingBottom: 40 },
  desktopMainContent: {
    maxWidth: 1600,
    alignSelf: "center",
    paddingHorizontal: 34,
    paddingTop: 32,
  },
  mobileMainContent: { padding: 16, paddingBottom: 32 },
  mobileHeader: {
    backgroundColor: palette.surface,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  mobileBrand: { fontSize: 28, fontWeight: "bold", color: palette.text },
  mobileSubtitle: { fontSize: 15, color: palette.muted, marginTop: 4 },
  mobileLogout: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: palette.dangerSurface,
    borderRadius: 8,
  },
  mobileLogoutText: { color: palette.dangerText, fontSize: 15, fontWeight: "bold" },
  mobileNav: {
    flexGrow: 0,
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  mobileNavContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  mobileNavItem: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: palette.surfaceAlt,
  },
  mobileNavItemActive: { backgroundColor: palette.accent },
  mobileNavText: { fontSize: 15, fontWeight: "600", color: palette.muted },
  mobileNavTextActive: { color: "#ffffff" },
  pageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 15,
    marginBottom: 30,
  },
  pageHeading: { flex: 1, minWidth: 200 },
  pageTitle: { color: palette.text, fontSize: 36, fontWeight: "bold" },
  pageSubtitle: { color: palette.muted, fontSize: 18, marginTop: 6 },
  themeButton: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 9,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  themeButtonText: { color: palette.text, fontSize: 17, fontWeight: "bold" },
  refreshButton: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 9,
    backgroundColor: palette.accent,
  },
  refreshButtonText: { color: "#ffffff", fontSize: 17, fontWeight: "bold" },
  sectionHeader: { marginBottom: 16, marginTop: 4 },
  sectionTitle: { fontSize: 25, fontWeight: "bold", color: palette.text },
  sectionDescription: { color: palette.subtle, fontSize: 15, marginTop: 5 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 15, marginBottom: 32 },
  desktopStatsGrid: { flexWrap: "nowrap" },
  statCard: {
    flexBasis: "46%",
    flexGrow: 1,
    minWidth: 130,
    padding: 18,
    borderRadius: 15,
    borderWidth: 1,
  },
  desktopStatCard: { flexBasis: 0, minWidth: 0, padding: 21 },
  statTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 17,
  },
  statIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  statIcon: { fontSize: 28, fontWeight: "bold" },
  statDot: { width: 8, height: 8, borderRadius: 4 },
  statLabel: { fontSize: 17, fontWeight: "600", color: palette.muted },
  statValue: { fontSize: 31, fontWeight: "bold", marginTop: 8 },
  statNote: { fontSize: 13, color: palette.subtle, marginTop: 7 },
  chartPanel: {
    backgroundColor: palette.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 20,
    marginBottom: 22,
  },
  chartAction: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: palette.accent,
    borderRadius: 9,
  },
  chartActionText: { color: "#ffffff", fontSize: 15, fontWeight: "bold" },
  chartControls: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 4,
  },
  chartSelection: { color: palette.muted, fontSize: 14, fontWeight: "600" },
  metricToggle: {
    flexDirection: "row",
    gap: 4,
    padding: 3,
    borderRadius: 10,
    backgroundColor: palette.surfaceAlt,
  },
  metricButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  metricButtonActive: { backgroundColor: palette.accent },
  metricButtonText: { color: palette.muted, fontSize: 13, fontWeight: "700" },
  metricButtonTextActive: { color: "#ffffff" },
  chartGrid: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "flex-end",
    minHeight: 180,
    paddingTop: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.divider,
  },
  chartColumn: {
    flex: 1,
    alignItems: "center",
    height: 170,
    paddingTop: 4,
    borderRadius: 8,
  },
  chartColumnSelected: { backgroundColor: palette.surfaceAlt },
  chartAmount: { color: palette.subtle, fontSize: 12, marginBottom: 8 },
  chartBarArea: {
    flex: 1,
    width: "46%",
    justifyContent: "flex-end",
    backgroundColor: palette.surfaceAlt,
    borderRadius: 8,
    overflow: "hidden",
  },
  chartBar: {
    width: "100%",
    minHeight: 4,
    backgroundColor: palette.accent,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  chartBarSelected: { opacity: 0.72 },
  chartMonth: { color: palette.muted, fontSize: 13, marginTop: 8 },
  dataGrid: { gap: 20, marginBottom: 26 },
  desktopDataGrid: { flexDirection: "row", alignItems: "flex-start" },
  dataPanel: {
    flex: 1,
    minWidth: 0,
    backgroundColor: palette.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 19,
  },
  panelHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  panelHeading: { flex: 1 },
  panelTitle: { fontSize: 21, fontWeight: "bold", color: palette.text },
  panelSubtitle: { fontSize: 15, color: palette.subtle, marginTop: 4 },
  viewAll: { fontSize: 15, fontWeight: "bold", color: palette.accent },
  emptyText: {
    textAlign: "center",
    color: palette.muted,
    paddingVertical: 24,
    fontSize: 17,
  },
  saleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: palette.divider,
  },
  saleIconBox: {
    width: 39,
    height: 39,
    borderRadius: 10,
    backgroundColor: palette.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  saleIcon: { fontSize: 27, color: palette.accent },
  saleDetails: { flex: 1 },
  saleTitle: { fontSize: 17, fontWeight: "bold", color: palette.text },
  saleDate: { fontSize: 13, color: palette.muted, marginTop: 4 },
  salePayment: { fontSize: 13, color: palette.accent, marginTop: 4 },
  saleAmount: { fontSize: 17, fontWeight: "bold", color: "#047857" },
  stockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 15,
    borderTopWidth: 1,
    borderTopColor: palette.divider,
  },
  stockProductInfo: { flex: 1 },
  stockProductName: { fontSize: 17, fontWeight: "bold", color: palette.text },
  stockThreshold: { fontSize: 13, color: palette.muted, marginTop: 5 },
  stockBarBackground: {
    height: 6,
    backgroundColor: palette.border,
    borderRadius: 5,
    overflow: "hidden",
    marginTop: 10,
  },
  stockBarFill: { height: 6, backgroundColor: palette.accent, borderRadius: 5 },
  stockBadge: {
    minWidth: 51,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.warningSurface,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 7,
  },
  stockBadgeNumber: { color: palette.warningText, fontWeight: "bold", fontSize: 21 },
  stockBadgeLabel: { color: palette.warningText, fontSize: 12, marginTop: 2 },
  stockOkBox: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 16 },
  stockOkIcon: { fontSize: 28, fontWeight: "bold", color: "#047857" },
  stockOkText: { flex: 1, fontSize: 17, lineHeight: 24, color: "#047857" },
  reportBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    padding: 20,
    borderRadius: 14,
    backgroundColor: palette.surfaceAlt,
  },
  reportBannerText: { flex: 1, minWidth: 180 },
  reportBannerTitle: { color: palette.text, fontSize: 20, fontWeight: "bold" },
  reportBannerDescription: { color: palette.muted, fontSize: 15, lineHeight: 22, marginTop: 6 },
  reportBannerArrow: { color: palette.accent, fontSize: 17, fontWeight: "bold" },
  errorCard: {
    padding: 16,
    marginBottom: 22,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.dangerBorder,
    backgroundColor: palette.dangerSurface,
  },
  errorText: { color: palette.dangerText, fontSize: 18, marginBottom: 12 },
  retryButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: palette.accent,
    borderRadius: 8,
  },
  retryButtonText: { color: "#ffffff", fontWeight: "bold" },
  footerText: { textAlign: "center", fontSize: 13, color: palette.subtle, marginTop: 26 },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: palette.background,
  },
  loadingText: { marginTop: 12, fontSize: 18, color: palette.muted },
  });
}
