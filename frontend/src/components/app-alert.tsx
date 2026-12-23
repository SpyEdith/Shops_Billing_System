import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Colors } from '@/constants/theme';
import { useThemeMode } from '@/hooks/use-theme';

type Dialog = {
  title: string;
  message: string;
  actionLabel: string;
  destructive: boolean;
  confirmation: boolean;
};

type AppAlertContextValue = {
  showAlert: (title: string, message: string) => void;
  confirm: (
    title: string,
    message: string,
    actionLabel?: string,
    destructive?: boolean,
  ) => Promise<boolean>;
};

const AppAlertContext = createContext<AppAlertContextValue | null>(null);

export function AppAlertProvider({ children }: { children: ReactNode }) {
  const { mode } = useThemeMode();
  const palette = Colors[mode];
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const confirmationResolver = useRef<((confirmed: boolean) => void) | null>(null);

  const complete = useCallback((confirmed: boolean) => {
    const resolve = confirmationResolver.current;
    confirmationResolver.current = null;
    setDialog(null);
    resolve?.(confirmed);
  }, []);

  const showAlert = useCallback((title: string, message: string) => {
    confirmationResolver.current?.(false);
    confirmationResolver.current = null;
    setDialog({
      title,
      message,
      actionLabel: 'Continue',
      destructive: false,
      confirmation: false,
    });
  }, []);

  const confirm = useCallback(
    (
      title: string,
      message: string,
      actionLabel = 'Continue',
      destructive = false,
    ) =>
      new Promise<boolean>((resolve) => {
        confirmationResolver.current?.(false);
        confirmationResolver.current = resolve;
        setDialog({
          title,
          message,
          actionLabel,
          destructive,
          confirmation: true,
        });
      }),
    [],
  );

  const value = useMemo(() => ({ showAlert, confirm }), [showAlert, confirm]);

  return (
    <AppAlertContext.Provider value={value}>
      {children}
      <Modal
        transparent
        animationType="fade"
        visible={dialog !== null}
        onRequestClose={() => complete(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close message"
            onPress={() => complete(false)}
            style={StyleSheet.absoluteFill}
          />
          {dialog && (
            <View
              accessibilityViewIsModal
              style={[styles.dialog, { maxWidth: Math.min(448, width - 32) }]}
            >
              <View style={styles.heading}>
                <View style={styles.infoIcon}>
                  <Text style={styles.infoIconText}>i</Text>
                </View>
                <Text accessibilityRole="header" style={styles.title}>
                  {dialog.title}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close message"
                  onPress={() => complete(false)}
                  style={styles.closeButton}
                >
                  <Text style={styles.closeButtonText}>×</Text>
                </Pressable>
              </View>
              <Text style={styles.message}>{dialog.message}</Text>
              <View style={styles.actions}>
                {dialog.confirmation && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => complete(false)}
                    style={({ pressed }) => [
                      styles.cancelButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => complete(dialog.confirmation)}
                  style={({ pressed }) => [
                    styles.actionButton,
                    dialog.destructive && styles.destructiveButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.actionButtonText}>
                    {dialog.actionLabel}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </AppAlertContext.Provider>
  );
}

export function useAppAlert() {
  const context = useContext(AppAlertContext);
  if (!context) {
    throw new Error('useAppAlert must be used within AppAlertProvider.');
  }
  return context;
}

function createStyles(palette: (typeof Colors)[keyof typeof Colors]) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
      backgroundColor: 'rgba(0, 0, 0, 0.48)',
    },
    dialog: {
      width: '100%',
      padding: 22,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.18,
      shadowRadius: 24,
      elevation: 12,
    },
    heading: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    infoIcon: {
      width: 22,
      height: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 11,
      backgroundColor: palette.surfaceAlt,
    },
    infoIconText: {
      color: palette.textSecondary,
      fontSize: 15,
      fontWeight: '800',
    },
    title: {
      flex: 1,
      color: palette.text,
      fontSize: 18,
      fontWeight: '700',
    },
    closeButton: {
      width: 30,
      height: 30,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 8,
    },
    closeButtonText: {
      color: palette.textSecondary,
      fontSize: 25,
      lineHeight: 28,
    },
    message: {
      marginTop: 12,
      color: palette.text,
      fontSize: 16,
      lineHeight: 24,
    },
    actions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
      marginTop: 22,
    },
    cancelButton: {
      minWidth: 76,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 15,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 7,
      backgroundColor: palette.surface,
    },
    cancelButtonText: {
      color: palette.textSecondary,
      fontSize: 14,
      fontWeight: '600',
    },
    actionButton: {
      minWidth: 84,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: 7,
      backgroundColor: palette.primary,
    },
    destructiveButton: {
      backgroundColor: palette.danger,
    },
    actionButtonText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '700',
    },
    pressed: {
      opacity: 0.78,
    },
  });
}
