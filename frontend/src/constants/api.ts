import Constants from "expo-constants";
import { Platform } from "react-native";

function getApiHost() {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return window.location.hostname;
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const ipv6Host = hostUri?.match(/^\[([^\]]+)\]/)?.[1];
  if (ipv6Host) return `[${ipv6Host}]`;
  if (hostUri) return hostUri.split(":")[0];

  return Platform.OS === "android" ? "10.0.2.2" : "localhost";
}

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || `http://${getApiHost()}:8000`
).replace(/\/+$/, "");