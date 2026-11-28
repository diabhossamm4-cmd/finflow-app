import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const shimUrl = pathToFileURL(path.resolve(__dirname, 'shims.mjs')).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'react-native' || specifier.startsWith('react-native/')) {
    return nextResolve('react-native-web', context);
  }
  if (specifier === 'react-native-safe-area-context' || specifier === 'expo-status-bar' || specifier === 'expo-router') {
    return { url: shimUrl, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
