export type ThemeMode = "light" | "dark" | "system";

export interface AccentColor {
  id: string;
  name: string;
  value: string;
}

export interface FontConfig {
  uiFont: string;
  editorFont: string;
  monoFont: string;
  urduFont: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
}
