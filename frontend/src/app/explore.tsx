import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Colors, type AppTheme } from "@/constants/theme";
import { useThemeMode } from "@/hooks/use-theme";

const shortcuts = [
  { title: "Create a bill", description: "Start a new sale and checkout.", icon: "▤", route: "/billing" },
  { title: "Manage products", description: "Review products, prices, and stock.", icon: "□", route: "/products" },
  { title: "View customers", description: "Manage customer profiles and history.", icon: "♙", route: "/customers" },
  { title: "Sales history", description: "Find a transaction or view its details.", icon: "↗", route: "/sales" },
  { title: "Reports", description: "Review sales and business performance.", icon: "▥", route: "/reports" },
] as const;

export default function Workspace() {
  const { mode } = useThemeMode();
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
    >
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>YOUR BUSINESS</Text>
        <Text style={styles.title}>Workspace</Text>
        <Text style={styles.description}>
          Jump into a day-to-day task or open a business module.
        </Text>
      </View>
      <View style={[styles.grid, width < 720 && styles.gridNarrow]}>
        {shortcuts.map((shortcut) => (
          <Pressable
            accessibilityRole="button"
            key={shortcut.route}
            onPress={() => router.push(shortcut.route)}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <View style={styles.iconBox}>
              <Text style={styles.icon}>{shortcut.icon}</Text>
            </View>
            <Text style={styles.cardTitle}>{shortcut.title}</Text>
            <Text style={styles.cardDescription}>{shortcut.description}</Text>
            <Text style={styles.openLink}>Open module <Text style={styles.arrow}>→</Text></Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function createStyles(palette: AppTheme) {
  return StyleSheet.create({
    scroll: { flex: 1, backgroundColor: palette.background },
    content: { width: "100%", maxWidth: 1500, alignSelf: "center", padding: 28, paddingBottom: 42 },
    heading: { marginBottom: 26 },
    eyebrow: { color: palette.primary, fontSize: 12, fontWeight: "800", letterSpacing: 1.5, marginBottom: 8 },
    title: { color: palette.text, fontSize: 38, fontWeight: "800" },
    description: { color: palette.muted, fontSize: 18, marginTop: 7, lineHeight: 27 },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
    gridNarrow: { flexDirection: "column" },
    card: { flexGrow: 1, flexBasis: 250, minWidth: 0, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 14, padding: 19 },
    cardPressed: { opacity: 0.78 },
    iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.primarySoft, marginBottom: 17 },
    icon: { color: palette.primary, fontSize: 25, fontWeight: "800" },
    cardTitle: { color: palette.text, fontSize: 19, fontWeight: "800" },
    cardDescription: { color: palette.muted, fontSize: 15, lineHeight: 22, marginTop: 7, minHeight: 36 },
    openLink: { color: palette.primary, fontSize: 15, fontWeight: "800", marginTop: 18 },
    arrow: { fontSize: 19 },
  });
}
