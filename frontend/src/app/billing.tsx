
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
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { API_URL } from "../constants/api";
import { useAppShell } from "@/components/app-shell";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppAlert } from "@/components/app-alert";

const NAV_ITEMS = [
  { label: "Dashboard", route: "/dashboard", icon: "⌂" },
  { label: "Billing", route: "/billing", icon: "▤" },
  { label: "Products", route: "/products", icon: "□" },
  { label: "Customers", route: "/customers", icon: "♙" },
  { label: "Sales History", route: "/sales", icon: "◷" },
  { label: "Reports", route: "/reports", icon: "▥" },
];

export default function Billing() {
  const { mode } = useThemeMode();
  const { showAlert } = useAppAlert();
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const isMobile = width < 1024;
  const inAppShell = useAppShell();

  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [cart, setCart] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] =
    useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [creatingBill, setCreatingBill] = useState(false);

  const showMessage = showAlert;

  const getToken = async () => {
    if (Platform.OS === "web") {
      return localStorage.getItem("access_token");
    }
    return await SecureStore.getItemAsync("access_token");
  };

  const loadProducts = async () => {
    try {
      setLoading(true);
      const token = await getToken();

      if (!token) {
        showMessage("Authentication required", "Please log in again.");
        router.replace("/");
        return;
      }

      const response = await fetch(`${API_URL}/products`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to load products.");
      }

      setProducts(Array.isArray(data) ? data : []);
    } catch (error: any) {
      showMessage(
        "Products error",
        error.message || "Unable to load products."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadCustomers = async () => {
    try {
      const token = await getToken();
      if (!token) return;

      const response = await fetch(`${API_URL}/customers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to load customers.");
      }

      setCustomers(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error("Load customers error:", error);
    }
  };

  useEffect(() => {
    loadProducts();
    loadCustomers();
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;

    return products.filter((product) =>
      String(product.product_name || "")
        .toLowerCase()
        .includes(query)
    );
  }, [products, search]);

  const addToCart = (product: any) => {
    const stock = Number(product.stock) || 0;

    if (stock <= 0) {
      showMessage("Out of stock", `${product.product_name} is unavailable.`);
      return;
    }

    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) => item.product_id === product.product_id
      );

      if (existing) {
        if (existing.quantity >= stock) {
          showMessage(
            "Stock limit",
            `Only ${stock} unit(s) of ${product.product_name} are available.`
          );
          return currentCart;
        }

        return currentCart.map((item) =>
          item.product_id === product.product_id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...currentCart,
        {
          product_id: product.product_id,
          product_name: product.product_name,
          price: Number(product.price) || 0,
          stock,
          quantity: 1,
          hsn_code: product.hsn_code,
          batch_no: product.batch_no,
          mfg_date: product.mfg_date,
          expiry_date: product.expiry_date,
          mrp: Number(product.mrp ?? product.price),
          gst_rate: Number(product.gst_rate || 0),
          discount_percent: Number(product.discount_percent || 0),
        },
      ];
    });
  };

  const increaseQuantity = (productId: number) => {
    setCart((currentCart) =>
      currentCart.map((item) =>
        item.product_id === productId
          ? {
              ...item,
              quantity: Math.min(item.quantity + 1, item.stock),
            }
          : item
      )
    );
  };

  const decreaseQuantity = (productId: number) => {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.product_id === productId
            ? { ...item, quantity: item.quantity - 1 }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const cartTotal = cart.reduce((total, item) => {
    const gross = Number(item.price) * Number(item.quantity);
    const taxable = gross * (1 - Number(item.discount_percent || 0) / 100);
    return total + taxable * (1 + Number(item.gst_rate || 0) / 100);
  }, 0);

  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const createBill = async () => {
    if (cart.length === 0) {
      showMessage("Empty cart", "Please add at least one product.");
      return;
    }

    try {
      setCreatingBill(true);

      const token = await getToken();
      if (!token) {
        showMessage("Authentication required", "Please log in again.");
        router.replace("/");
        return;
      }

      const saleData = {
        customer_id: selectedCustomerId,
        payment_method: paymentMethod,
        items: cart.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
      };

      const response = await fetch(`${API_URL}/sales`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(saleData),
      });

      const data = await response.json();

      if (!response.ok) {
        showMessage(
          "Could not create bill",
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail || "Please try again.")
        );
        return;
      }

      setCart([]);
      setSelectedCustomerId(null);
      setPaymentMethod("Cash");

      await loadProducts();

      showMessage("Bill created successfully", `Sale ID: ${data.sale_id}\nTotal: ₹${Number(data.total_amount ?? cartTotal).toFixed(2)}\nDownload the tax invoice from Sales History.`);
    } catch (error: any) {
      showMessage(
        "Billing error",
        error.message || "Something went wrong while creating the bill."
      );
    } finally {
      setCreatingBill(false);
    }
  };

  const navigate = (route: string) => {
    if (route !== pathname) {
      router.push(route as any);
    }
  };

  const renderNavigation = () => (
    <View style={styles.navList}>
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.route;

        return (
          <TouchableOpacity
            key={item.route}
            style={[styles.navItem, active && styles.activeNavItem]}
            onPress={() => navigate(item.route)}
          >
            <Text style={[styles.navIcon, active && styles.activeNavText]}>
              {item.icon}
            </Text>
            <Text
              style={[
                styles.navLabel,
                active && styles.activeNavText,
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <View style={styles.app}>
      {!inAppShell && !isMobile && (
        <View style={styles.sidebar}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>S</Text>
            </View>
            <View>
              <Text style={styles.brandName}>ShopBilling</Text>
              <Text style={styles.brandSubtitle}>MANAGEMENT SYSTEM</Text>
            </View>
          </View>

          <Text style={styles.navHeading}>MAIN MENU</Text>
          <ScrollView style={styles.sidebarMenuScroll} contentContainerStyle={styles.sidebarMenuContent} showsVerticalScrollIndicator nestedScrollEnabled>
            {renderNavigation()}
          </ScrollView>

          <View style={styles.sidebarFooter}>
            <Text style={styles.sidebarFooterTitle}>Shop Management</Text>
            <Text style={styles.sidebarFooterText}>
              Manage your store in one place.
            </Text>
          </View>
        </View>
      )}

      <View style={styles.main}>
        {isMobile && !inAppShell && (
          <View style={styles.mobileBrand}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>S</Text>
            </View>
            <Text style={styles.brandName}>ShopBilling</Text>
          </View>
        )}

        {isMobile && !inAppShell && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.mobileNav}
            contentContainerStyle={styles.mobileNavContent}
          >
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.route;
              return (
                <TouchableOpacity
                  key={item.route}
                  style={[
                    styles.mobileNavItem,
                    active && styles.mobileNavItemActive,
                  ]}
                  onPress={() => navigate(item.route)}
                >
                  <Text
                    style={[
                      styles.mobileNavText,
                      active && styles.activeNavText,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <ScrollView
          style={styles.contentScroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.pageHeader}>
            <View style={styles.pageHeading}>
              <Text style={styles.pageTitle}>Billing</Text>
              <Text style={styles.pageSubtitle}>
                Create a bill and complete a customer sale.
              </Text>
            </View>
            <View style={styles.newBillButton}>
              <View style={styles.newBillDot} />
              <Text style={styles.newBillButtonText}>New bill</Text>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Products in cart</Text>
              <Text style={styles.summaryValue}>{totalItems}</Text>
              <Text style={styles.summaryHint}>Total units</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Cart total</Text>
              <Text style={styles.summaryValue}>
                ₹{cartTotal.toFixed(2)}
              </Text>
              <Text style={styles.summaryHint}>Current bill amount</Text>
            </View>
          </View>

          <View style={[styles.workspace, isMobile && styles.workspaceMobile]}>
            <View style={styles.leftColumn}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.cardTitle}>Select products</Text>
                    <Text style={styles.cardSubtitle}>
                      Choose items to add them to your bill.
                    </Text>
                  </View>
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>
                      {filteredProducts.length} items
                    </Text>
                  </View>
                </View>

                <TextInput
                  style={styles.searchInput}
                  placeholder="Search products..."
                  placeholderTextColor="#94a3b8"
                  value={search}
                  onChangeText={setSearch}
                />

                {loading ? (
                  <ActivityIndicator
                    size="large"
                    color={palette.primary}
                    style={styles.loader}
                  />
                ) : filteredProducts.length === 0 ? (
                  <Text style={styles.emptyText}>
                    {search
                      ? "No products match your search."
                      : "No products found. Add products first."}
                  </Text>
                ) : (
                  <View style={styles.productGrid}>
                    {filteredProducts.map((product) => {
                      const stock = Number(product.stock) || 0;
                      const inCart =
                        cart.find(
                          (item) =>
                            item.product_id === product.product_id
                        )?.quantity || 0;
                      const unavailable = stock <= 0;

                      return (
                        <TouchableOpacity
                          key={product.product_id}
                          style={[
                            styles.productCard,
                            unavailable && styles.unavailableCard,
                          ]}
                          onPress={() => addToCart(product)}
                          disabled={unavailable}
                        >
                          <View style={styles.productTop}>
                            <View style={styles.productIcon}>
                              <Text style={styles.productIconText}>
                                {String(product.product_name || "?")
                                  .charAt(0)
                                  .toUpperCase()}
                              </Text>
                            </View>
                            {inCart > 0 && (
                              <View style={styles.inCartBadge}>
                                <Text style={styles.inCartBadgeText}>
                                  {inCart} added
                                </Text>
                              </View>
                            )}
                          </View>

                          <Text
                            style={styles.productName}
                            numberOfLines={2}
                          >
                            {product.product_name}
                          </Text>
                          <Text style={styles.productPrice}>
                            ₹{Number(product.price).toFixed(2)} + {Number(product.gst_rate || 0)}% GST
                          </Text>
                          <Text
                            style={[
                              styles.stockText,
                              unavailable && styles.outOfStockText,
                            ]}
                          >
                            {unavailable
                              ? "Out of stock"
                              : `${stock} in stock`}
                          </Text>
                          <View style={styles.addProductButton}>
                            <Text style={styles.addProductText}>
                              {unavailable ? "Unavailable" : "+ Add to bill"}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>

            <View style={styles.rightColumn}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.cardTitle}>Customer</Text>
                    <Text style={styles.cardSubtitle}>
                      Select a customer or use walk-in.
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.customerOption,
                    selectedCustomerId === null &&
                      styles.selectedCustomer,
                  ]}
                  onPress={() => setSelectedCustomerId(null)}
                >
                  <View style={styles.customerAvatar}>
                    <Text style={styles.customerAvatarText}>W</Text>
                  </View>
                  <View style={styles.customerDetails}>
                    <Text style={styles.customerName}>
                      Walk-in Customer
                    </Text>
                    <Text style={styles.customerInfo}>
                      No customer details required
                    </Text>
                  </View>
                  <Text style={styles.radioText}>
                    {selectedCustomerId === null ? "●" : "○"}
                  </Text>
                </TouchableOpacity>

                {customers.map((customer) => (
                  <TouchableOpacity
                    key={customer.customer_id}
                    style={[
                      styles.customerOption,
                      selectedCustomerId === customer.customer_id &&
                        styles.selectedCustomer,
                    ]}
                    onPress={() =>
                      setSelectedCustomerId(customer.customer_id)
                    }
                  >
                    <View style={styles.customerAvatar}>
                      <Text style={styles.customerAvatarText}>
                        {String(customer.customer_name || "?")
                          .charAt(0)
                          .toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.customerDetails}>
                      <Text style={styles.customerName}>
                        {customer.customer_name}
                      </Text>
                      <Text style={styles.customerInfo}>
                        {customer.phone || "No phone number"}
                      </Text>
                    </View>
                    <Text style={styles.radioText}>
                      {selectedCustomerId === customer.customer_id
                        ? "●"
                        : "○"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.cardTitle}>Current bill</Text>
                    <Text style={styles.cardSubtitle}>
                      {cart.length} different product(s)
                    </Text>
                  </View>
                  {cart.length > 0 && (
                    <TouchableOpacity onPress={() => setCart([])}>
                      <Text style={styles.clearText}>Clear all</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {cart.length === 0 ? (
                  <View style={styles.emptyCart}>
                    <Text style={styles.emptyCartIcon}>▤</Text>
                    <Text style={styles.emptyCartTitle}>
                      Your cart is empty
                    </Text>
                    <Text style={styles.emptyText}>
                      Select a product to start a bill.
                    </Text>
                  </View>
                ) : (
                  cart.map((item) => (
                    <View
                      key={item.product_id}
                      style={styles.cartItem}
                    >
                      <View style={styles.cartItemDetails}>
                        <Text style={styles.cartProductName}>
                          {item.product_name}
                        </Text>
                        <Text style={styles.cartInfo}>
                          ₹{item.price.toFixed(2)} per unit
                        </Text>
                        <Text style={styles.cartSubtotal}>
                          ₹{(item.price * item.quantity).toFixed(2)}
                        </Text>
                      </View>

                      <View style={styles.quantityControls}>
                        <TouchableOpacity
                          style={styles.quantityButton}
                          onPress={() =>
                            decreaseQuantity(item.product_id)
                          }
                        >
                          <Text style={styles.quantityButtonText}>−</Text>
                        </TouchableOpacity>
                        <Text style={styles.quantityText}>
                          {item.quantity}
                        </Text>
                        <TouchableOpacity
                          style={styles.quantityButton}
                          onPress={() =>
                            increaseQuantity(item.product_id)
                          }
                        >
                          <Text style={styles.quantityButtonText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}

                <View style={styles.divider} />

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total amount</Text>
                  <Text style={styles.totalAmount}>
                    ₹{cartTotal.toFixed(2)}
                  </Text>
                </View>

                <Text style={styles.paymentHeading}>Payment method</Text>
                <View style={styles.paymentOptions}>
                  {["Cash", "Card", "UPI"].map((method) => (
                    <TouchableOpacity
                      key={method}
                      style={[
                        styles.paymentOption,
                        paymentMethod === method &&
                          styles.selectedPayment,
                      ]}
                      onPress={() => setPaymentMethod(method)}
                    >
                      <Text
                        style={[
                          styles.paymentText,
                          paymentMethod === method &&
                            styles.selectedPaymentText,
                        ]}
                      >
                        {method}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={[
                    styles.createBillButton,
                    (creatingBill || cart.length === 0) &&
                      styles.disabledBillButton,
                  ]}
                  onPress={createBill}
                  disabled={creatingBill || cart.length === 0}
                >
                  {creatingBill ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.createBillButtonText}>
                      Complete Sale  →
                    </Text>
                  )}
                </TouchableOpacity>

                <Text style={styles.secureNote}>
                  Stock is updated after a successful sale.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function createStyles(palette: AppTheme) {
  return StyleSheet.create({
  app: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: palette.background,
    minHeight: "100%",
  },
  sidebar: {
    width: 245,
    height: "100vh" as any,
    flexShrink: 0,
    backgroundColor: palette.sidebar,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 20,
    overflow: "hidden",
  },
  sidebarMenuScroll: { flex: 1, minHeight: 0 },
  sidebarMenuContent: { paddingBottom: 16 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 38,
    paddingHorizontal: 5,
  },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandIconText: {
    color: "#ffffff",
    fontSize: 29,
    fontWeight: "800",
  },
  brandName: {
    color: palette.sidebarText,
    fontSize: 22,
    fontWeight: "800",
  },
  brandSubtitle: {
    color: palette.sidebarMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 3,
  },
  navHeading: {
    color: palette.sidebarMuted,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 12,
    paddingHorizontal: 10,
  },
  navList: {
    gap: 6,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 12,
  },
  activeNavItem: {
    backgroundColor: palette.sidebarActive,
  },
  navIcon: {
    width: 22,
    textAlign: "center",
    color: palette.sidebarMuted,
    fontSize: 25,
  },
  navLabel: {
    color: palette.sidebarMuted,
    fontSize: 18,
    fontWeight: "600",
  },
  activeNavText: {
    color: palette.sidebarText,
    fontWeight: "800",
  },
  sidebarFooter: {
    marginTop: "auto",
    backgroundColor: palette.sidebarActive,
    borderRadius: 12,
    padding: 14,
  },
  sidebarFooterTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: palette.sidebarText,
  },
  sidebarFooterText: {
    color: palette.sidebarMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
  mobileBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 10,
  },
  pageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 15,
    marginBottom: 30,
    paddingHorizontal: 0,
  },
  pageHeading: {
    flex: 1,
    minWidth: 200,
  },
  pageTitle: {
    fontSize: 36,
    fontWeight: "800",
    color: palette.text,
  },
  pageSubtitle: {
    fontSize: 18,
    color: palette.muted,
    marginTop: 6,
  },
  newBillButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 17,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: palette.primary,
  },
  newBillDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: "#ffffff",
  },
  newBillButtonText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
  },
  mobileNav: {
    maxHeight: 54,
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  mobileNavContent: {
    paddingHorizontal: 12,
    alignItems: "center",
    gap: 7,
  },
  mobileNavItem: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 9,
  },
  mobileNavItemActive: {
    backgroundColor: palette.primarySoft,
  },
  mobileNavText: {
    fontSize: 15,
    color: palette.muted,
    fontWeight: "700",
  },
  contentScroll: {
    flex: 1,
  },
  content: {
    padding: 24,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 1500,
    alignSelf: "center",
  },
  summaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 20,
  },
  summaryCard: {
    flex: 1,
    flexBasis: 140,
    minWidth: 0,
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 18,
  },
  summaryLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: palette.muted,
  },
  summaryValue: {
    fontSize: 31,
    fontWeight: "800",
    color: palette.text,
    marginTop: 10,
  },
  summaryHint: {
    fontSize: 13,
    color: palette.muted,
    marginTop: 5,
  },
  workspace: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: 20,
  },
  workspaceMobile: {
    flexDirection: "column",
  },
  leftColumn: {
    flex: 1.25,
    flexBasis: 360,
    minWidth: 0,
  },
  rightColumn: {
    flex: 1,
    flexBasis: 320,
    minWidth: 0,
    gap: 20,
  },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 20,
    ...(Platform.OS === "web"
      ? { boxShadow: "0px 3px 12px rgba(26, 38, 66, 0.04)" }
      : {
          elevation: 2,
          shadowColor: "#1a2642",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
        }),
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 18,
  },
  cardTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: palette.text,
  },
  cardSubtitle: {
    fontSize: 15,
    color: palette.muted,
    marginTop: 5,
    lineHeight: 21,
  },
  countBadge: {
    backgroundColor: palette.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  countBadgeText: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: "800",
  },
  searchInput: {
    height: 44,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: 13,
    fontSize: 18,
    color: palette.text,
    marginBottom: 17,
    outlineStyle: "none" as any,
  },
  loader: {
    padding: 30,
  },
  productGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  productCard: {
    width: "47%" as any,
    flexGrow: 1,
    flexBasis: 145,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 13,
    backgroundColor: palette.surface,
  },
  unavailableCard: {
    opacity: 0.55,
  },
  productTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 5,
    marginBottom: 12,
  },
  productIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  productIconText: {
    fontSize: 21,
    fontWeight: "800",
    color: palette.primary,
  },
  inCartBadge: {
    backgroundColor: palette.infoSoft,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  inCartBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: palette.info,
  },
  productName: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "800",
    minHeight: 34,
  },
  productPrice: {
    color: palette.primary,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 7,
  },
  stockText: {
    color: palette.success,
    fontSize: 13,
    marginTop: 5,
  },
  outOfStockText: {
    color: palette.danger,
  },
  addProductButton: {
    backgroundColor: palette.primarySoft,
    borderRadius: 7,
    paddingVertical: 9,
    alignItems: "center",
    marginTop: 12,
  },
  addProductText: {
    fontSize: 13,
    fontWeight: "800",
    color: palette.primary,
  },
  customerOption: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    padding: 11,
    marginBottom: 9,
    gap: 10,
  },
  selectedCustomer: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  customerAvatar: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  customerAvatarText: {
    color: palette.primary,
    fontSize: 18,
    fontWeight: "800",
  },
  customerDetails: {
    flex: 1,
    minWidth: 0,
  },
  customerName: {
    fontSize: 15,
    fontWeight: "800",
    color: palette.text,
  },
  customerInfo: {
    fontSize: 13,
    color: palette.muted,
    marginTop: 4,
  },
  radioText: {
    color: palette.primary,
    fontSize: 22,
    fontWeight: "800",
  },
  clearText: {
    color: palette.danger,
    fontSize: 15,
    fontWeight: "700",
  },
  emptyCart: {
    alignItems: "center",
    paddingVertical: 23,
  },
  emptyCartIcon: {
    color: palette.primary,
    fontSize: 40,
    marginBottom: 8,
  },
  emptyCartTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 5,
  },
  emptyText: {
    fontSize: 15,
    color: palette.muted,
    lineHeight: 24,
  },
  cartItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.divider,
  },
  cartItemDetails: {
    flex: 1,
    minWidth: 0,
  },
  cartProductName: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "800",
  },
  cartInfo: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 4,
  },
  cartSubtotal: {
    color: palette.primary,
    fontSize: 17,
    fontWeight: "800",
    marginTop: 5,
  },
  quantityControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  quantityButton: {
    width: 29,
    height: 29,
    borderRadius: 8,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityButtonText: {
    color: palette.primary,
    fontSize: 24,
    fontWeight: "800",
  },
  quantityText: {
    minWidth: 14,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "800",
    color: palette.text,
  },
  divider: {
    height: 1,
    backgroundColor: palette.divider,
    marginTop: 17,
    marginBottom: 15,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  totalLabel: {
    fontSize: 18,
    color: palette.muted,
    fontWeight: "700",
  },
  totalAmount: {
    fontSize: 28,
    color: palette.primary,
    fontWeight: "900",
  },
  paymentHeading: {
    fontSize: 17,
    fontWeight: "800",
    color: palette.text,
    marginTop: 22,
    marginBottom: 11,
  },
  paymentOptions: {
    flexDirection: "row",
    gap: 8,
  },
  paymentOption: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    backgroundColor: palette.surface,
  },
  selectedPayment: {
    borderColor: palette.primary,
    backgroundColor: palette.primarySoft,
  },
  paymentText: {
    fontSize: 15,
    color: palette.muted,
    fontWeight: "700",
  },
  selectedPaymentText: {
    color: palette.primary,
    fontWeight: "900",
  },
  createBillButton: {
    backgroundColor: palette.primary,
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    minHeight: 48,
  },
  createBillButtonText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "800",
  },
  disabledBillButton: {
    opacity: 0.5,
  },
  secureNote: {
    color: palette.muted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 11,
  },
  });
}
