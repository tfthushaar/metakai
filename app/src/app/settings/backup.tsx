import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { exportBackup, pickAndRestoreBackup } from '../../core/backup';
import { connectDrive, deleteDriveBackup, disconnectDrive, syncDrive, useDrive } from '../../core/drive';
import { currentGoogleUser } from '../../core/google';
import { useSettings } from '../../core/store/settings';
import { useTheme } from '../../core/theme/ThemeProvider';
import { SPACE } from '../../core/theme/typography';
import { Button } from '../../ui/Button';
import { ListGroup, ListRow } from '../../ui/List';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { toast } from '../../ui/Toast';
import { Toggle } from '../../ui/Toggle';

const when = (iso: string) => new Date(iso).toLocaleString([], { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' });

export default function BackupSettings() {
  const { colors } = useTheme();
  const drive = useSettings((s) => s.drive);
  const set = useSettings((s) => s.set);
  const status = useDrive();
  const [connecting, setConnecting] = useState(false);
  const [withPhotos, setWithPhotos] = useState(true);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const connect = async () => {
    setConnecting(true);
    try {
      const email = await connectDrive();
      if (!email) return;
      set({ drive: { ...drive, enabled: true, email } });
      await syncDrive();
      const { error } = useDrive.getState();
      toast(error ?? 'In sync with your Google account');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not sign in with Google.');
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = () =>
    Alert.alert('Stop syncing?', 'Your data stays on this device. Deleting the copy in Google Drive stops sync on your other devices too; they keep their data.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: () => disconnectDrive() },
      {
        text: 'Sign out and delete copy',
        style: 'destructive',
        onPress: () =>
          deleteDriveBackup()
            .then(() => toast('Copy deleted from Google Drive'))
            .catch((e) => toast(e instanceof Error ? e.message : 'Could not delete the copy.')),
      },
    ]);

  const syncNow = async () => {
    // Web sign-ins last an hour; after that, syncing can start with signing in again.
    if (Platform.OS === 'web' && !(await currentGoogleUser())) {
      await connectDrive().catch((e) => toast(e instanceof Error ? e.message : 'Could not reach Google.'));
      return;
    }
    await syncDrive();
    toast(useDrive.getState().error ?? 'Up to date');
  };

  const doExport = async () => {
    setBusy('export');
    try {
      const { records, photos } = await exportBackup(withPhotos);
      toast(`Backup ready · ${records.toLocaleString('en-US')} records${photos ? `, ${photos} photos` : ''}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create the backup.');
    } finally {
      setBusy(null);
    }
  };

  const doImport = () =>
    Alert.alert('Restore a backup?', 'Records from the file are merged into this device. Where both have the same record, the newer one is kept. Your profile, current goal and settings come from the backup.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Choose file',
        onPress: async () => {
          setBusy('import');
          try {
            const result = await pickAndRestoreBackup();
            if (result) toast(`Restored ${result.records.toLocaleString('en-US')} records${result.photos ? ` and ${result.photos} photos` : ''}`);
          } catch (e) {
            toast(e instanceof Error ? e.message : 'Could not restore that file.');
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  const statusText =
    status.status === 'syncing'
      ? 'Syncing…'
      : status.status === 'error'
        ? status.error
        : drive.lastSyncedAt
          ? `Last synced ${when(drive.lastSyncedAt)}`
          : 'Not synced yet';

  return (
    <Screen title="Backup & sync" back>
      <Text variant="subhead" tone="secondary">
        Sign in with the same Google account on your phone and laptop to see the same data on both. It travels through a private folder in your own Google Drive, and each device keeps a full copy that works offline.
      </Text>

      {drive.enabled ? (
        <>
          <ListGroup
            header="Google account"
            footer={
              Platform.OS === 'web'
                ? 'Changes reach your other devices within about a minute while Metakai is open on them. Google sign-ins in a browser last an hour. Metakai renews them when you open it, or asks for one tap. Progress photos stay on your phones.'
                : 'Changes reach your other devices within about a minute while Metakai is open on them. Photos upload once.'
            }
          >
            <ListRow icon="cloud" title={drive.email ?? 'Google account'} subtitle={statusText ?? undefined} />
            <ListRow icon="refresh" title="Sync now" onPress={syncNow} chevron={false} />
          </ListGroup>
          <ListGroup>
            <ListRow title="Sign out" destructive onPress={disconnect} chevron={false} />
          </ListGroup>
        </>
      ) : (
        <View style={{ gap: SPACE.sm, marginTop: SPACE.xl }}>
          <Button title="Sign in with Google" icon="cloud" onPress={connect} loading={connecting} />
          <Text variant="caption" tone="tertiary" align="center">
            If you already use Metakai with this account, that profile and goal are used here and the logs are combined. Metakai can’t see your other Drive files.
          </Text>
        </View>
      )}

      <ListGroup header="Backup file" footer="Save the file anywhere, such as Files, email or another cloud. Restoring merges it into this device.">
        {Platform.OS !== 'web' && <ListRow title="Include progress photos" accessory={<Toggle value={withPhotos} onChange={setWithPhotos} />} />}
        <ListRow icon="arrowUp" title={busy === 'export' ? 'Preparing…' : 'Export backup file'} onPress={busy ? undefined : doExport} chevron={false} />
        <ListRow icon="arrowDown" title={busy === 'import' ? 'Restoring…' : 'Restore from file'} onPress={busy ? undefined : doImport} chevron={false} />
      </ListGroup>
    </Screen>
  );
}
