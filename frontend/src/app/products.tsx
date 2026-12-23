
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useEffect, useMemo, useState } from "react";
import { router, usePathname } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { API_URL } from "../constants/api";
import { useAppShell } from "@/components/app-shell";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";
import { useAppAlert } from "@/components/app-alert";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/dashboard", icon: "⌂" },
  { label: "Billing", path: "/billing", icon: "▤" },
  { label: "Products", path: "/products", icon: "□" },
  { label: "Customers", path: "/customers", icon: "♙" },
  { label: "Sales History", path: "/sales", icon: "◷" },
  { label: "Reports", path: "/reports", icon: "▥" },
];

export default function Products() {
  const { mode } = useThemeMode();
  const { showAlert, confirm } = useAppAlert();
  const showMessage = showAlert;
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const isDesktop = width >= 1024;
  const isMobile = width < 768;
  const inAppShell = useAppShell();

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [stock, setStock] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [hsnCode, setHsnCode] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [mrp, setMrp] = useState("");
  const [gstRate, setGstRate] = useState("0");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [saving, setSaving] = useState(false);

  const [showEditForm, setShowEditForm] = useState(false);
  const [editingProductId, setEditingProductId] =
    useState<number | null>(null);
  const [editProductName, setEditProductName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCostPrice, setEditCostPrice] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editLowStockThreshold, setEditLowStockThreshold] = useState("5");
  const [editHsnCode, setEditHsnCode] = useState("");
  const [editBatchNo, setEditBatchNo] = useState("");
  const [editMfgDate, setEditMfgDate] = useState("");
  const [editExpiryDate, setEditExpiryDate] = useState("");
  const [editMrp, setEditMrp] = useState("");
  const [editGstRate, setEditGstRate] = useState("0");
  const [editDiscountPercent, setEditDiscountPercent] = useState("0");

  const getToken = async () => {
    return Platform.OS === "web"
      ? localStorage.getItem("access_token")
      : await SecureStore.getItemAsync("access_token");
  };

  const loadProducts = async (query = search) => {
    setLoading(true);

    try {
      const token = await getToken();

      if (!token) {
        setProducts([]);
        showMessage("Login required", "Please log in again.");
        router.replace("/");
        return;
      }

      const trimmedQuery = query.trim();
      const url = trimmedQuery
        ? `${API_URL}/products/search?name=${encodeURIComponent(trimmedQuery)}`
        : `${API_URL}/products`;

      const response = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Failed to load products."
        );
      }

      setProducts(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error("Products API error:", error);
      showMessage(
        "Products error",
        error.message || "Unable to connect to the server."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts("");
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

  const resetAddForm = () => {
    setProductName("");
    setPrice("");
    setCostPrice("");
    setStock("");
    setLowStockThreshold("5");
    setHsnCode(""); setBatchNo(""); setMfgDate(""); setExpiryDate("");
    setMrp(""); setGstRate("0"); setDiscountPercent("0");
  };

  const closeEditForm = () => {
    setShowEditForm(false);
    setEditingProductId(null);
    setEditProductName("");
    setEditPrice("");
    setEditCostPrice("");
    setEditStock("");
    setEditLowStockThreshold("5");
    setEditHsnCode(""); setEditBatchNo(""); setEditMfgDate(""); setEditExpiryDate("");
    setEditMrp(""); setEditGstRate("0"); setEditDiscountPercent("0");
  };

  const openAddForm = () => {
    closeEditForm();
    setShowAddForm((previous) => !previous);
  };

  const createProduct = async () => {
    if (
      !productName.trim() ||
      price.trim() === "" ||
      costPrice.trim() === "" ||
      stock.trim() === "" ||
      lowStockThreshold.trim() === ""
    ) {
      showMessage("Missing information", "Please enter a product name and all required product values.");
      return;
    }

    const sellingPrice = Number(price);
    const purchasePrice = Number(costPrice);
    const quantity = Number(stock);
    const threshold = Number(lowStockThreshold);

    if (
      !Number.isFinite(sellingPrice) ||
      !Number.isFinite(purchasePrice) ||
      !Number.isInteger(quantity) ||
      !Number.isInteger(threshold) ||
      sellingPrice < 0 ||
      purchasePrice < 0 ||
      quantity < 0 ||
      threshold <= 0
    ) {
      showMessage(
        "Invalid values",
        "Enter valid prices and non-negative whole-number stock. The low-stock threshold must be greater than zero."
      );
      return;
    }

    if (purchasePrice > sellingPrice) {
      showMessage(
        "Invalid prices",
        "Cost price cannot be greater than selling price."
      );
      return;
    }

    try {
      setSaving(true);
      const token = await getToken();

      if (!token) {
        showMessage("Login required", "Please log in again.");
        router.replace("/");
        return;
      }

      const response = await fetch(`${API_URL}/products`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          product_name: productName.trim(),
          price: sellingPrice,
          cost_price: purchasePrice,
          stock: quantity,
          low_stock_threshold: threshold,
          hsn_code: hsnCode.trim() || null, batch_no: batchNo.trim() || null,
          mfg_date: mfgDate.trim() || null, expiry_date: expiryDate.trim() || null,
          mrp: mrp.trim() ? Number(mrp) : sellingPrice,
          gst_rate: Number(gstRate || 0), discount_percent: Number(discountPercent || 0),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to create product.");
      }

      resetAddForm();
      setShowAddForm(false);
      await loadProducts(search);
      showMessage("Success", "Product created successfully.");
    } catch (error: any) {
      showMessage(
        "Create product error",
        error.message || "Unable to create product."
      );
    } finally {
      setSaving(false);
    }
  };

  const openEditForm = (product: any) => {
    setShowAddForm(false);
    setEditingProductId(product.product_id);
    setEditProductName(String(product.product_name ?? ""));
    setEditPrice(String(product.price ?? ""));
    setEditCostPrice(String(product.cost_price ?? ""));
    setEditStock(String(product.stock ?? ""));
    setEditLowStockThreshold(String(product.low_stock_threshold ?? 5));
    setEditHsnCode(String(product.hsn_code ?? "")); setEditBatchNo(String(product.batch_no ?? ""));
    setEditMfgDate(String(product.mfg_date ?? "")); setEditExpiryDate(String(product.expiry_date ?? ""));
    setEditMrp(String(product.mrp ?? product.price ?? "")); setEditGstRate(String(product.gst_rate ?? 0));
    setEditDiscountPercent(String(product.discount_percent ?? 0));
    setShowEditForm(true);
  };

  const updateProduct = async () => {
    if (editingProductId === null) {
      showMessage("Error", "No product selected.");
      return;
    }

    if (
      !editProductName.trim() ||
      editPrice.trim() === "" ||
      editCostPrice.trim() === "" ||
      editStock.trim() === "" ||
      editLowStockThreshold.trim() === ""
    ) {
      showMessage("Missing information", "Please enter a product name and all required product values.");
      return;
    }

    const sellingPrice = Number(editPrice);
    const purchasePrice = Number(editCostPrice);
    const quantity = Number(editStock);
    const threshold = Number(editLowStockThreshold);

    if (
      !Number.isFinite(sellingPrice) ||
      !Number.isFinite(purchasePrice) ||
      !Number.isInteger(quantity) ||
      !Number.isInteger(threshold) ||
      sellingPrice < 0 ||
      purchasePrice < 0 ||
      quantity < 0 ||
      threshold <= 0
    ) {
      showMessage(
        "Invalid values",
        "Enter valid prices and non-negative whole-number stock. The low-stock threshold must be greater than zero."
      );
      return;
    }

    if (purchasePrice > sellingPrice) {
      showMessage(
        "Invalid prices",
        "Cost price cannot be greater than selling price."
      );
      return;
    }

    try {
      setSaving(true);
      const token = await getToken();

      if (!token) {
        showMessage("Login required", "Please log in again.");
        router.replace("/");
        return;
      }

      const response = await fetch(
        `${API_URL}/products/${editingProductId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            product_name: editProductName.trim(),
            price: sellingPrice,
            cost_price: purchasePrice,
            stock: quantity,
            low_stock_threshold: threshold,
            hsn_code: editHsnCode.trim() || null, batch_no: editBatchNo.trim() || null,
            mfg_date: editMfgDate.trim() || null, expiry_date: editExpiryDate.trim() || null,
            mrp: editMrp.trim() ? Number(editMrp) : sellingPrice,
            gst_rate: Number(editGstRate || 0), discount_percent: Number(editDiscountPercent || 0),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to update product.");
      }

      closeEditForm();
      await loadProducts(search);
      showMessage("Success", "Product updated successfully.");
    } catch (error: any) {
      showMessage(
        "Update product error",
        error.message || "Unable to update product."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (productId: number) => {
    const performDelete = async () => {
      try {
        const token = await getToken();

        if (!token) {
          showMessage("Login required", "Please log in again.");
          router.replace("/");
          return;
        }

        const response = await fetch(`${API_URL}/products/${productId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Failed to delete product.");
        }

        await loadProducts(search);
        showMessage("Product deleted", "The product was deleted successfully.");
      } catch (error: any) {
        showMessage(
          "Delete product error",
          error.message || "Unable to delete product."
        );
      }
    };

    const confirmed = await confirm(
      "Delete product",
      "Are you sure you want to delete this product?",
      "Delete",
      true,
    );
    if (confirmed) {
      await performDelete();
    }
  };

  const navigateTo = (path: string) => {
    if (path !== pathname) router.push(path as any);
  };

  const renderNavigation = () => (
    <View style={styles.navItems}>
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.path;

        return (
          <TouchableOpacity
            key={item.path}
            style={[styles.navItem, active && styles.navItemActive]}
            onPress={() => navigateTo(item.path)}
          >
            <Text style={[styles.navIcon, active && styles.navTextActive]}>
              {item.icon}
            </Text>
            <Text style={[styles.navText, active && styles.navTextActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderInput = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    numeric = false
  ) => (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        style={styles.formInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={`Enter ${label.toLowerCase()}`}
        placeholderTextColor={palette.muted}
        keyboardType={numeric ? "numeric" : "default"}
      />
    </View>
  );

  const renderProductForm = (editing: boolean) => (
    <View style={styles.formCard}>
      <View style={styles.formHeader}>
        <View>
          <Text style={styles.formTitle}>
            {editing ? "Edit Product" : "Add New Product"}
          </Text>
          <Text style={styles.formSubtitle}>
            {editing
              ? "Update this product's information."
              : "Enter the product details below."}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.formCloseButton}
          onPress={() => {
            if (editing) closeEditForm();
            else {
              setShowAddForm(false);
              resetAddForm();
            }
          }}
        >
          <Text style={styles.formCloseText}>✕</Text>
        </TouchableOpacity>
      </View>

      {renderInput(
        "Product name",
        editing ? editProductName : productName,
        editing ? setEditProductName : setProductName
      )}
      <View style={styles.formRow}>
        <View style={styles.formColumn}>
          {renderInput(
            "Selling price (₹)",
            editing ? editPrice : price,
            editing ? setEditPrice : setPrice,
            true
          )}
        </View>
        <View style={styles.formColumn}>
          {renderInput(
            "Cost price (₹)",
            editing ? editCostPrice : costPrice,
            editing ? setEditCostPrice : setCostPrice,
            true
          )}
        </View>
      </View>
      <View style={styles.formRow}>
        <View style={styles.formColumn}>
          {renderInput(
            "Stock quantity",
            editing ? editStock : stock,
            editing ? setEditStock : setStock,
            true
          )}
        </View>
        <View style={styles.formColumn}>
          {renderInput(
            "Low-stock threshold",
            editing ? editLowStockThreshold : lowStockThreshold,
            editing ? setEditLowStockThreshold : setLowStockThreshold,
            true
          )}
        </View>
      </View>

      {!editing && (
        <>
          <Text style={styles.formSubtitle}>Tax invoice details</Text>
          <View style={styles.formRow}>
            <View style={styles.formColumn}>
              {renderInput("HSN / SAC code", hsnCode, setHsnCode)}
            </View>
            <View style={styles.formColumn}>
              {renderInput("Batch number", batchNo, setBatchNo)}
            </View>
          </View>
          <View style={styles.formRow}>
            <View style={styles.formColumn}>
              {renderInput("MFG date (DD-MM-YYYY)", mfgDate, setMfgDate)}
            </View>
            <View style={styles.formColumn}>
              {renderInput("Expiry date (DD-MM-YYYY)", expiryDate, setExpiryDate)}
            </View>
          </View>
          <View style={styles.formRow}>
            <View style={styles.formColumn}>
              {renderInput("MRP (₹)", mrp, setMrp, true)}
            </View>
            <View style={styles.formColumn}>
              {renderInput("GST rate (%)", gstRate, setGstRate, true)}
            </View>
            <View style={styles.formColumn}>
              {renderInput("Discount (%)", discountPercent, setDiscountPercent, true)}
            </View>
          </View>
        </>
      )}

      <View style={styles.formActions}>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => {
            if (editing) closeEditForm();
            else {
              setShowAddForm(false);
              resetAddForm();
            }
          }}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.saveButton, saving && styles.disabledButton]}
          disabled={saving}
          onPress={() => void (editing ? updateProduct() : createProduct())}
        >
          <Text style={styles.saveButtonText}>
            {saving
              ? "Saving..."
              : editing
                ? "Save Changes"
                : "Save Product"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.app}>
      {isDesktop && !inAppShell && (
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
        {!isDesktop && !inAppShell && (
          <View style={styles.mobileBrand}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>S</Text>
            </View>
            <View style={styles.mobileBrandText}>
              <Text style={styles.brandName}>ShopBilling</Text>
              <Text style={styles.brandSubtitle}>MANAGEMENT SYSTEM</Text>
            </View>
          </View>
        )}

        {!isDesktop && !inAppShell && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.mobileNav}
            contentContainerStyle={styles.mobileNavContent}
          >
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.path;
              return (
                <TouchableOpacity
                  key={item.path}
                  style={[
                    styles.mobileNavItem,
                    active && styles.mobileNavItemActive,
                  ]}
                  onPress={() => navigateTo(item.path)}
                >
                  <Text
                    style={[
                      styles.mobileNavText,
                      active && styles.mobileNavTextActive,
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
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.pageHeader}>
            <View style={styles.headingBlock}>
              <Text style={styles.breadcrumb}>Management / Products</Text>
              <Text style={styles.pageTitle}>Products</Text>
              <Text style={styles.pageSubtitle}>
                Manage your inventory, prices and stock levels.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.addButton}
              onPress={openAddForm}
            >
              <Text style={styles.addButtonText}>
                {showAddForm ? "Cancel" : "+ Add Product"}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}>
              <Text style={styles.summaryIconText}>▣</Text>
            </View>
            <View>
              <Text style={styles.summaryLabel}>Products loaded</Text>
              <Text style={styles.summaryValue}>{products.length}</Text>
            </View>
          </View>

          <View style={styles.searchCard}>
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name..."
              placeholderTextColor={palette.muted}
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={() => void loadProducts(search)}
              returnKeyType="search"
            />
            <TouchableOpacity
              style={styles.searchButton}
              onPress={() => void loadProducts(search)}
            >
              <Text style={styles.searchButtonText}>Search</Text>
            </TouchableOpacity>
          </View>

          {showAddForm && renderProductForm(false)}
          {showEditForm && renderProductForm(true)}

          <View style={styles.listHeader}>
            <View>
              <Text style={styles.sectionTitle}>All Products</Text>
              <Text style={styles.sectionSubtitle}>Your current inventory</Text>
            </View>
            <TouchableOpacity
              style={styles.refreshButton}
              onPress={() => void loadProducts(search)}
            >
              <Text style={styles.refreshButtonText}>↻ Refresh</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={palette.primary} />
              <Text style={styles.loadingText}>Loading products...</Text>
            </View>
          ) : filteredProducts.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyIcon}>▣</Text>
              <Text style={styles.emptyTitle}>No products found</Text>
              <Text style={styles.emptyText}>
                {search
                  ? "Try another product name."
                  : "Add your first product to get started."}
              </Text>
              {!search && (
                <TouchableOpacity
                  style={styles.emptyAddButton}
                  onPress={() => {
                    closeEditForm();
                    setShowAddForm(true);
                  }}
                >
                  <Text style={styles.emptyAddButtonText}>+ Add Product</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View
              style={[
                styles.productGrid,
                isMobile && styles.productGridMobile,
              ]}
            >
              {filteredProducts.map((product) => {
                const isLowStock =
                  Number(product.stock) <=
                  Number(product.low_stock_threshold);

                return (
                  <View key={product.product_id} style={styles.productCard}>
                    <View style={styles.productCardHeader}>
                      <View style={styles.productIcon}>
                        <Text style={styles.productIconText}>▣</Text>
                      </View>
                      <View style={styles.productIdentity}>
                        <Text
                          style={styles.productName}
                          numberOfLines={2}
                        >
                          {product.product_name}
                        </Text>
                        <Text style={styles.productId}>
                          Product ID: {product.product_id}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.stockBadge,
                          isLowStock
                            ? styles.lowStockBadge
                            : styles.inStockBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.stockBadgeText,
                            isLowStock
                              ? styles.lowStockText
                              : styles.inStockText,
                          ]}
                        >
                          {isLowStock ? "Low Stock" : "In Stock"}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardDivider} />

                    <View style={styles.detailsGrid}>
                      <View style={styles.detailItem}>
                        <Text style={styles.detailLabel}>Selling Price</Text>
                        <Text style={styles.detailValue}>
                          ₹{Number(product.price).toFixed(2)}
                        </Text>
                      </View>
                      <View style={styles.detailItem}>
                        <Text style={styles.detailLabel}>Cost Price</Text>
                        <Text style={styles.detailValue}>
                          ₹{Number(product.cost_price).toFixed(2)}
                        </Text>
                      </View>
                      <View style={styles.detailItem}>
                        <Text style={styles.detailLabel}>Stock Quantity</Text>
                        <Text
                          style={[
                            styles.detailValue,
                            isLowStock && styles.lowStockQuantity,
                          ]}
                        >
                          {product.stock}
                        </Text>
                      </View>
                      <View style={styles.detailItem}>
                        <Text style={styles.detailLabel}>Low Stock Limit</Text>
                        <Text style={styles.detailValue}>
                          {product.low_stock_threshold}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.productActions}>
                      <TouchableOpacity
                        style={styles.editButton}
                        onPress={() => openEditForm(product)}
                      >
                        <Text style={styles.editButtonText}>✎ Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={() => void deleteProduct(product.product_id)}
                      >
                        <Text style={styles.deleteButtonText}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <Text style={styles.footerText}>
            ShopBilling · Product Management
          </Text>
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
    width: 240,
    height: "100vh" as any,
    flexShrink: 0,
    backgroundColor: palette.sidebar,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    paddingHorizontal: 13,
    paddingTop: 22,
    paddingBottom: 18,
    overflow: "hidden",
  },
  sidebarMenuScroll: { flex: 1, minHeight: 0 },
  sidebarMenuContent: { paddingBottom: 16 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 7,
    marginBottom: 35,
  },
  brandIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandIconText: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "800",
  },
  brandName: {
    color: palette.sidebarText,
    fontSize: 20,
    fontWeight: "800",
  },
  brandSubtitle: {
    color: palette.sidebarMuted,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 3,
    letterSpacing: 0.5,
  },
  navItems: {
    gap: 6,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 11,
    borderRadius: 10,
  },
  navItemActive: {
    backgroundColor: palette.sidebarActive,
  },
  navIcon: {
    color: palette.sidebarMuted,
    fontSize: 22,
    width: 20,
    textAlign: "center",
  },
  navText: {
    color: palette.sidebarMuted,
    fontSize: 17,
    fontWeight: "600",
  },
  navTextActive: {
    color: palette.sidebarText,
    fontWeight: "800",
  },
  sidebarFooter: {
    marginTop: "auto",
    backgroundColor: palette.sidebarActive,
    padding: 13,
    borderRadius: 12,
  },
  sidebarFooterTitle: {
    color: palette.sidebarText,
    fontSize: 15,
    fontWeight: "800",
  },
  sidebarFooterText: {
    color: palette.sidebarMuted,
    fontSize: 13,
    marginTop: 5,
    lineHeight: 20,
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
  mobileBrand: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    padding: 14,
    gap: 10,
  },
  mobileBrandText: {
    flex: 1,
  },
  mobileNav: {
    backgroundColor: palette.surface,
    maxHeight: 52,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  mobileNavContent: {
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 7,
  },
  mobileNavItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
  },
  mobileNavItemActive: {
    backgroundColor: palette.primarySoft,
  },
  mobileNavText: {
    color: palette.muted,
    fontSize: 15,
    fontWeight: "700",
  },
  mobileNavTextActive: {
    color: palette.primary,
    fontWeight: "800",
  },
  contentScroll: {
    flex: 1,
  },
  content: {
    padding: 24,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 1450,
    alignSelf: "center",
  },
  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 14,
    marginBottom: 20,
  },
  headingBlock: {
    flex: 1,
    minWidth: 190,
  },
  breadcrumb: {
    color: palette.muted,
    fontSize: 13,
    marginBottom: 8,
  },
  pageTitle: {
    color: palette.text,
    fontSize: 36,
    fontWeight: "900",
  },
  pageSubtitle: {
    color: palette.muted,
    fontSize: 17,
    marginTop: 5,
  },
  addButton: {
    backgroundColor: palette.primary,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  addButtonText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
  },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 13,
    padding: 15,
    paddingRight: 32,
    marginBottom: 20,
    gap: 12,
  },
  summaryIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryIconText: {
    color: palette.primary,
    fontSize: 27,
    fontWeight: "800",
  },
  summaryLabel: {
    color: palette.muted,
    fontSize: 13,
  },
  summaryValue: {
    color: palette.text,
    fontSize: 27,
    fontWeight: "900",
    marginTop: 3,
  },
  searchCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 11,
    paddingLeft: 12,
    paddingRight: 7,
    minHeight: 47,
    marginBottom: 24,
    gap: 8,
  },
  searchIcon: {
    color: palette.muted,
    fontSize: 28,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: palette.text,
    fontSize: 17,
    paddingVertical: 10,
    outlineStyle: "none" as any,
  },
  searchButton: {
    backgroundColor: palette.primarySoft,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 13,
  },
  searchButtonText: {
    color: palette.primary,
    fontSize: 15,
    fontWeight: "800",
  },
  formCard: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 20,
    marginBottom: 24,
  },
  formHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 18,
  },
  formTitle: {
    color: palette.text,
    fontSize: 24,
    fontWeight: "800",
  },
  formSubtitle: {
    color: palette.muted,
    fontSize: 15,
    marginTop: 5,
  },
  formCloseButton: {
    width: 31,
    height: 31,
    borderRadius: 8,
    backgroundColor: palette.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  formCloseText: {
    color: palette.textSecondary,
    fontSize: 18,
    fontWeight: "800",
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    color: palette.textSecondary,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 7,
  },
  formInput: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 17,
    color: palette.text,
  },
  formRow: {
    flexDirection: "row",
    gap: 12,
  },
  formColumn: {
    flex: 1,
    minWidth: 0,
  },
  formActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 6,
  },
  cancelButton: {
    backgroundColor: palette.surfaceAlt,
    paddingVertical: 11,
    paddingHorizontal: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonText: {
    color: palette.textSecondary,
    fontSize: 17,
    fontWeight: "700",
  },
  saveButton: {
    backgroundColor: palette.primary,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.6,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginBottom: 17,
  },
  sectionTitle: {
    color: palette.text,
    fontSize: 25,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 4,
  },
  refreshButton: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  refreshButtonText: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: "800",
  },
  productGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    gap: 14,
  },
  productGridMobile: {
    flexDirection: "column",
  },
  productCard: {
    flexGrow: 1,
    flexBasis: 270,
    minWidth: 0,
    maxWidth: 440,
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 16,
    ...(Platform.OS === "web"
      ? { boxShadow: "0px 3px 12px rgba(20, 32, 58, 0.04)" }
      : {
          elevation: 2,
          shadowColor: "#14203a",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 7,
        }),
  },
  productCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  productIcon: {
    width: 39,
    height: 39,
    borderRadius: 10,
    backgroundColor: palette.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  productIconText: {
    color: palette.primary,
    fontSize: 25,
    fontWeight: "800",
  },
  productIdentity: {
    flex: 1,
    minWidth: 0,
  },
  productName: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "900",
  },
  productId: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 4,
  },
  stockBadge: {
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 6,
  },
  lowStockBadge: {
    backgroundColor: palette.dangerSoft,
  },
  inStockBadge: {
    backgroundColor: palette.successSoft,
  },
  stockBadgeText: {
    fontSize: 11,
    fontWeight: "900",
  },
  lowStockText: {
    color: palette.danger,
  },
  inStockText: {
    color: palette.success,
  },
  cardDivider: {
    height: 1,
    backgroundColor: palette.divider,
    marginVertical: 15,
  },
  detailsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 15,
  },
  detailItem: {
    flexBasis: "40%",
    flexGrow: 1,
    minWidth: 90,
  },
  detailLabel: {
    color: palette.muted,
    fontSize: 12,
    marginBottom: 6,
  },
  detailValue: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "900",
  },
  lowStockQuantity: {
    color: palette.danger,
  },
  productActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 17,
  },
  editButton: {
    flex: 1,
    backgroundColor: palette.warningSoft,
    borderWidth: 1,
    borderColor: palette.warning,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  editButtonText: {
    color: palette.warning,
    fontSize: 15,
    fontWeight: "900",
  },
  deleteButton: {
    flex: 1,
    backgroundColor: palette.dangerSoft,
    borderWidth: 1,
    borderColor: palette.danger,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  deleteButtonText: {
    color: palette.danger,
    fontSize: 15,
    fontWeight: "900",
  },
  loadingCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    padding: 40,
    alignItems: "center",
  },
  loadingText: {
    color: palette.muted,
    fontSize: 15,
    marginTop: 12,
  },
  emptyCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    padding: 35,
    alignItems: "center",
  },
  emptyIcon: {
    color: palette.primary,
    fontSize: 43,
    marginBottom: 10,
  },
  emptyTitle: {
    color: palette.text,
    fontSize: 21,
    fontWeight: "900",
  },
  emptyText: {
    color: palette.muted,
    fontSize: 15,
    textAlign: "center",
    marginTop: 7,
    lineHeight: 22,
  },
  emptyAddButton: {
    backgroundColor: palette.primary,
    borderRadius: 9,
    paddingVertical: 11,
    paddingHorizontal: 16,
    marginTop: 17,
  },
  emptyAddButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
  },
  footerText: {
    color: palette.muted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 32,
  },
  });
}
