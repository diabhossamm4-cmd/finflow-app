import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { formatMinorUnits } from '../../utils/money';
import { Tilt3DCard } from '../common/Tilt3DCard';

interface BalanceCardProps {
  currency: string;
  amountCents: string;
  formatted?: string;
  isPrimary?: boolean;
  onAddMoney?: () => void;
}

const CURRENCY_META: Record<
  string,
  {
    symbol: string;
    name: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    badgeBg: string;
    gradient: [string, string, string];
  }
> = {
  USD: {
    symbol: '$',
    name: 'US Dollar',
    icon: 'logo-usd',
    color: '#10B981',
    badgeBg: 'bg-emerald-500/10 border-emerald-500/20',
    gradient: ['#0B132B', '#1C2541', '#0B132B']
  },
  EUR: {
    symbol: '€',
    name: 'Euro',
    icon: 'logo-euro',
    color: '#6366F1',
    badgeBg: 'bg-indigo-500/10 border-indigo-500/20',
    gradient: ['#0F172A', '#1E1B4B', '#0F172A']
  },
  GBP: {
    symbol: '£',
    name: 'British Pound',
    icon: 'cash-outline',
    color: '#8B5CF6',
    badgeBg: 'bg-purple-500/10 border-purple-500/20',
    gradient: ['#180A2E', '#2D124D', '#180A2E']
  },
  EGP: {
    symbol: 'E£',
    name: 'Egyptian Pound',
    icon: 'card-outline',
    color: '#F59E0B',
    badgeBg: 'bg-amber-500/10 border-amber-500/20',
    gradient: ['#1F1604', '#3D2A08', '#1F1604']
  }
};

export const BalanceCard: React.FC<BalanceCardProps> = ({
  currency,
  amountCents,
  isPrimary = false,
  onAddMoney
}) => {
  const [isFlipped, setIsFlipped] = useState(false);

  const meta = CURRENCY_META[currency.toUpperCase()] || {
    symbol: currency,
    name: currency,
    icon: 'wallet-outline',
    color: '#6366F1',
    badgeBg: 'bg-slate-700/20 border-slate-700',
    gradient: ['#0F172A', '#1E1B4B', '#0F172A']
  };

  const displayBalance = formatMinorUnits(amountCents);

  if (isPrimary) {
    // Front Face of the 3D Card
    const frontCard = (
      <LinearGradient
        colors={meta.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cardGradient}
      >
        {/* Decorative 3D Ambient Glow Spheres */}
        <View className="absolute -right-10 -top-10 w-44 h-44 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
        <View className="absolute -left-10 -bottom-10 w-40 h-40 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Card Header */}
        <View className="flex-row justify-between items-center mb-6">
          <View className="flex-row items-center">
            {/* 3D Metallic Emblem */}
            <View className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 items-center justify-center mr-3 shadow-md shadow-indigo-500/20">
              <LinearGradient
                colors={['rgba(255,255,255,0.2)', 'transparent']}
                style={StyleSheet.absoluteFill}
                className="rounded-2xl"
              />
              <Text className="text-2xl font-black text-indigo-300">
                {meta.symbol}
              </Text>
            </View>
            <View>
              <Text className="text-white text-base font-black tracking-tight">
                {meta.name}
              </Text>
              <View className="flex-row items-center mt-0.5">
                <View className="w-2 h-2 rounded-full bg-emerald-400 mr-1.5 shadow-sm shadow-emerald-400" />
                <Text className="text-slate-300 text-xs font-bold">
                  Primary Ledger • {currency}
                </Text>
              </View>
            </View>
          </View>

          {/* 3D Flip Action / Contactless Badge */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Flip card to view details"
            onPress={() => setIsFlipped(!isFlipped)}
            className="flex-row items-center bg-white/10 px-3 py-1.5 rounded-full border border-white/20 shadow-sm"
          >
            <Ionicons name="repeat" size={13} color="#C7D2FE" style={{ marginRight: 4 }} />
            <Text className="text-indigo-200 text-[11px] font-extrabold uppercase tracking-wider">
              Flip 3D
            </Text>
          </TouchableOpacity>
        </View>

        {/* Balance Display */}
        <View className="mb-6">
          <Text className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">
            Total Available Balance
          </Text>
          <View className="flex-row items-baseline">
            <Text className="text-slate-400 text-2xl font-bold mr-2">
              {meta.symbol}
            </Text>
            <Text className="text-white text-4xl sm:text-5xl font-black tracking-tight">
              {displayBalance}
            </Text>
          </View>
        </View>

        {/* Card Footer / Add Money Quick Action */}
        <View className="flex-row items-center gap-3">
          {onAddMoney && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Deposit funds to ${currency} wallet`}
              onPress={onAddMoney}
              className="flex-1 bg-indigo-600 border border-indigo-400/40 border-b-4 border-b-indigo-800 py-3.5 px-4 rounded-2xl flex-row items-center justify-center shadow-lg shadow-indigo-600/40"
            >
              <Ionicons name="add-circle" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text className="text-white text-sm font-black tracking-wide">
                Deposit Funds
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="View card security info"
            onPress={() => setIsFlipped(true)}
            className="w-13 h-13 rounded-2xl bg-white/10 border border-white/15 border-b-4 border-b-white/5 items-center justify-center shadow-sm"
          >
            <Ionicons name="shield-checkmark-outline" size={20} color="#A5B4FC" />
          </TouchableOpacity>
        </View>

        {/* Bottom Card Texture Strip */}
        <View className="flex-row justify-between items-center mt-4 pt-3 border-t border-white/10">
          <Text className="text-slate-400 text-[10px] font-mono tracking-widest uppercase">
            Double-Entry Verified
          </Text>
          <View className="flex-row items-center">
            <Ionicons name="wifi" size={13} color="#A5B4FC" style={{ transform: [{ rotate: '90deg' }], marginRight: 4 }} />
            <Text className="text-slate-300 text-[10px] font-extrabold uppercase">
              Instant
            </Text>
          </View>
        </View>
      </LinearGradient>
    );

    // Back Face of the 3D Card
    const backCard = (
      <LinearGradient
        colors={['#1E1B4B', '#0F172A', '#0B0F19']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cardGradient}
      >
        {/* Magnetic Stripe */}
        <View className="w-full h-10 bg-slate-950/90 -mx-6 mb-5" />

        {/* Virtual Card Chip & Account Reference */}
        <View className="px-1 mb-5">
          <View className="flex-row justify-between items-center mb-3">
            <Text className="text-slate-400 text-xs font-bold uppercase tracking-wider">
              Virtual Account
            </Text>
            <View className="bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 rounded-full">
              <Text className="text-emerald-400 text-[10px] font-extrabold uppercase">
                Active & Secure
              </Text>
            </View>
          </View>

          <Text className="text-white font-mono text-lg font-bold tracking-widest mb-1">
            •••• •••• •••• 8842
          </Text>
          <Text className="text-slate-400 text-[11px] font-medium">
            IBAN: EG42 FINF 0001 0284 9283 8842
          </Text>
        </View>

        {/* Security CVV & Settlement Speed */}
        <View className="flex-row justify-between items-center bg-white/5 border border-white/10 p-3 rounded-2xl mb-5">
          <View>
            <Text className="text-slate-400 text-[10px] font-bold uppercase">
              Settlement Engine
            </Text>
            <Text className="text-white text-xs font-bold mt-0.5">
              Atomic 2-Phase Commit
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-slate-400 text-[10px] font-bold uppercase">
              CVV
            </Text>
            <Text className="text-indigo-300 font-mono text-xs font-extrabold mt-0.5">
              •••
            </Text>
          </View>
        </View>

        {/* Flip Back Action Button */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Flip back to balance"
          onPress={() => setIsFlipped(false)}
          className="w-full bg-slate-800 border border-slate-700 border-b-4 border-b-slate-950 py-3.5 px-4 rounded-2xl flex-row items-center justify-center shadow-md"
        >
          <Ionicons name="arrow-undo" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text className="text-white text-sm font-black tracking-wide">
            Back to Balance View
          </Text>
        </TouchableOpacity>
      </LinearGradient>
    );

    return (
      <View className="mb-6">
        <Tilt3DCard
          isFlipped={isFlipped}
          onFlip={() => setIsFlipped(!isFlipped)}
          backContent={backCard}
          className="w-full"
        >
          {frontCard}
        </Tilt3DCard>
      </View>
    );
  }

  // Multi-Currency Portfolio Item
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`${meta.name} Balance: ${displayBalance} ${currency}`}
      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-300 dark:border-b-slate-950 rounded-2xl p-4 sm:p-4.5 mb-3 flex-row justify-between items-center shadow-sm"
    >
      <View className="flex-row items-center flex-1 mr-3">
        {/* 3D Icon Container */}
        <View
          className={`w-12 h-12 rounded-2xl items-center justify-center mr-3.5 border border-b-2 shadow-sm ${meta.badgeBg}`}
        >
          <Text className="text-xl font-black" style={{ color: meta.color }}>
            {meta.symbol}
          </Text>
        </View>
        <View className="flex-1">
          <View className="flex-row items-center">
            <Text className="text-slate-900 dark:text-white text-base font-extrabold tracking-tight mr-1.5">
              {currency}
            </Text>
            <Text className="text-slate-400 dark:text-slate-500 text-xs font-semibold">
              • {meta.name}
            </Text>
          </View>
          <Text className="text-slate-500 dark:text-slate-400 text-xs font-medium mt-0.5">
            Instant Ledger Wallet
          </Text>
        </View>
      </View>

      <View className="items-end">
        <Text className="text-slate-900 dark:text-white text-base sm:text-lg font-black tracking-tight">
          {meta.symbol} {displayBalance}
        </Text>
        {onAddMoney && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Deposit ${currency}`}
            onPress={onAddMoney}
            className="mt-1 py-1 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-500/20 active:opacity-60"
          >
            <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-extrabold">
              + Deposit
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardGradient: {
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(15, 23, 42, 0.8)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8
  }
});
