import React, { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

export class RootErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    if (__DEV__) {
      console.error('RootErrorBoundary caught error:', error, errorInfo);
    }
  }

  handleRestart = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false
    });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.container}>
            {/* 3D Warning Shield */}
            <View style={styles.iconWell}>
              <Ionicons name="shield-half" size={32} color="#F59E0B" />
            </View>

            <Text style={styles.title}>System Recovery Mode</Text>
            <Text style={styles.subtitle}>
              FinFlow encountered an unexpected interface issue. Your account balances, transactions, and cryptographic keys remain safe and intact.
            </Text>

            {/* Reload Button */}
            <TouchableOpacity
              onPress={this.handleRestart}
              style={styles.button}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.buttonText}>Restart Application</Text>
            </TouchableOpacity>

            {/* Collapsible Tech Details in DEV */}
            {__DEV__ && this.state.error && (
              <View style={styles.devSection}>
                <TouchableOpacity
                  onPress={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                  style={styles.devToggle}
                >
                  <Text style={styles.devToggleText}>
                    {this.state.showDetails ? 'Hide Technical Diagnostics ▲' : 'Show Technical Diagnostics ▼'}
                  </Text>
                </TouchableOpacity>

                {this.state.showDetails && (
                  <ScrollView style={styles.devBox} showsVerticalScrollIndicator={false}>
                    <Text style={styles.devErrorName}>
                      {this.state.error.name}: {this.state.error.message}
                    </Text>
                    {this.state.error.stack && (
                      <Text style={styles.devStack}>{this.state.error.stack}</Text>
                    )}
                  </ScrollView>
                )}
              </View>
            )}
          </View>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#080C14'
  },
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center'
  },
  iconWell: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(180, 83, 9, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.5
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 28,
    maxWidth: 320
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4F46E5',
    borderWidth: 1,
    borderColor: '#6366F1',
    borderBottomWidth: 4,
    borderBottomColor: '#3730A3',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 16,
    width: '100%',
    maxWidth: 280,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800'
  },
  devSection: {
    width: '100%',
    marginTop: 28
  },
  devToggle: {
    paddingVertical: 8,
    alignItems: 'center'
  },
  devToggleText: {
    color: '#A5B4FC',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase'
  },
  devBox: {
    maxHeight: 180,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 12,
    padding: 12,
    marginTop: 8
  },
  devErrorName: {
    color: '#F43F5E',
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 6,
    fontFamily: 'monospace'
  },
  devStack: {
    color: '#64748B',
    fontSize: 9.5,
    fontFamily: 'monospace',
    lineHeight: 14
  }
});
