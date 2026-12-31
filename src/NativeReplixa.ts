import {
  TurboModuleRegistry,
  type CodegenTypes,
  type TurboModule,
} from 'react-native';

/**
 * Codegen spec of the native module. Apps use the typed API in `./index`.
 */
export interface Spec extends TurboModule {
  configure(websiteId: string, options: Object): Promise<void>;
  openChat(presentation: string, rtl: boolean): Promise<void>;
  closeChat(): Promise<void>;
  identify(user: Object): Promise<Object>;
  setCustomData(data: Object): Promise<void>;
  reset(): Promise<void>;
  getUnreadCount(): Promise<number>;

  readonly onEvent: CodegenTypes.EventEmitter<Object>;
}

// `get`, not `getEnforcing`: a missing binary (Expo Go, no rebuild) is reported
// as a typed error on first use instead of crashing at import time.
export default TurboModuleRegistry.get<Spec>('RNReplixa');
