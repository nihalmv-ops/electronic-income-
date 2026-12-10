import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';
import { getAuthenticatedRequestConfig } from '../services/apiClient';

export async function downloadAndShareFile(
  endpoint: string,
  fileName: string,
  mimeType?: string
): Promise<string> {
  const { url, headers } = await getAuthenticatedRequestConfig(endpoint);

  if (Platform.OS === 'web') {
    await Linking.openURL(url);
    return url;
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const destination = new File(Paths.cache, safeName);
  const downloaded = await File.downloadFileAsync(url, destination, {
    headers,
    idempotent: true,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(downloaded.uri, {
      mimeType,
      dialogTitle: safeName,
    });
  }
  return downloaded.uri;
}
