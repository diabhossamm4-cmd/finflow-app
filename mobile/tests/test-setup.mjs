import { register } from 'node:module';
import Module from 'node:module';
import React from 'react';

globalThis.__DEV__ = true;
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

register('./rn-loader.mjs', import.meta.url);

const origResolve = Module._resolveFilename;
Module._resolveFilename = function(request, parent, isMain, options) {
  if (request === 'react-native' || request.startsWith('react-native/')) {
    return origResolve.call(this, 'react-native-web', parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};

const origRequire = Module.prototype.require;
Module.prototype.require = function(request) {
  if (request === 'react-native' || request.startsWith('react-native/')) {
    return origRequire.call(this, 'react-native-web');
  }
  if (request === 'react-native-safe-area-context') {
    return {
      SafeAreaProvider: ({ children }) =>
        React.createElement('div', { 'data-testid': 'safe-area-provider' }, children),
      useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 })
    };
  }
  if (request === 'expo-status-bar') {
    return { StatusBar: () => null };
  }
  if (request === 'expo-router') {
    return {
      Slot: () =>
        React.createElement(
          'div',
          { 'data-testid': 'actionable-slot' },
          'ACTIONABLE_FINANCIAL_ROUTE'
        ),
      useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }),
      usePathname: () => '/'
    };
  }
  if (request === 'nativewind') {
    return {
      useColorScheme: () => ({ colorScheme: 'light', setColorScheme: () => {} }),
      colorScheme: { get: () => 'light', set: () => {} }
    };
  }
  if (request === 'react-native-gesture-handler') {
    return {
      GestureHandlerRootView: ({ children, style }) =>
        React.createElement('div', { style, 'data-testid': 'gesture-handler-root' }, children)
    };
  }
  if (request === 'react-native-network-logger') {
    return {
      default: () => null,
      startNetworkLogging: () => {}
    };
  }
  if (request.includes('@expo/vector-icons')) {
    return {
      Ionicons: () => null,
      MaterialIcons: () => null,
      Feather: () => null
    };
  }
  if (request.endsWith('.css') || request.endsWith('.png') || request.endsWith('.jpg')) {
    return {};
  }
  return origRequire.call(this, request);
};
