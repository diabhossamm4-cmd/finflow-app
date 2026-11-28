import React from 'react';

export const Slot = () => React.createElement('div', { 'data-testid': 'actionable-slot' }, 'ACTIONABLE_FINANCIAL_ROUTE');
export const StatusBar = () => null;
export const SafeAreaProvider = ({ children }) => React.createElement('div', { 'data-testid': 'safe-area-provider' }, children);
export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });
export const useRouter = () => ({ push: () => {}, replace: () => {}, back: () => {} });
export const usePathname = () => '/';
export default { Slot, StatusBar, SafeAreaProvider, useSafeAreaInsets, useRouter, usePathname };
