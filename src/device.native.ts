import { Platform } from 'react-native'
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID
export const supportsPush = !!projectId
export async function requestDevice() {
  if (!projectId) throw Error('Device reminders are unavailable on this build.')
  const api = await import('expo-notifications')
  if (Platform.OS === 'android')
    await api.setNotificationChannelAsync('default', {
      name: 'Reminders',
      importance: api.AndroidImportance.DEFAULT,
    })
  const permission = await api.requestPermissionsAsync()
  if (!permission.granted)
    throw Error('Notifications are off. Your in-app actions remain available.')
  return (await api.getExpoPushTokenAsync({ projectId })).data
}
