// Type definitions for configuration

export interface AppConfig {
  gateway: {
    url: string;
    token: string;
  };
  api: {
    baseUrl: string;
  };
}

export interface UserSettings {
  theme: 'light' | 'dark' | 'auto';
  language: string;
  autoSave: boolean;
}
