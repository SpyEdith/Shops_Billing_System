import { Stack } from "expo-router";
import { usePathname } from "expo-router";
import { AppAlertProvider } from "@/components/app-alert";
import { AppShell } from "@/components/app-shell";
import { ThemeProvider } from "@/hooks/use-theme";

export default function RootLayout() {
  const pathname = usePathname();
  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { flex: 1 },
      }}
    />
  );

  return (
    <ThemeProvider>
      <AppAlertProvider>
        {pathname === "/" ? stack : <AppShell>{stack}</AppShell>}
      </AppAlertProvider>
    </ThemeProvider>
  );
}