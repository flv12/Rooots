import { File } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { useToast } from '@/components/toast';
import { fr } from '@/i18n/fr';
import { usePlantsStore } from '@/store/plants-store';

import { importBackupFile, previewBackupFile } from './device';
import { exportBackup, getLastBackupAt, shareBackup } from './export';
import { BackupFormatError, summarize } from './format';

const confirmReplace = (title: string, body: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      body,
      [
        { text: fr.plant.cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: fr.settings.importReplace, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );

/** Export / import of the user's data from Settings. */
export function useBackup() {
  const db = useSQLiteContext();
  const toast = useToast();
  const { plants, reload } = usePlantsStore();
  const [busy, setBusy] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  const refreshLast = useCallback(() => {
    getLastBackupAt(db)
      .then(setLastBackupAt)
      .catch(() => {});
  }, [db]);

  useEffect(refreshLast, [refreshLast]);

  const exportNow = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      toast.show({ message: fr.settings.exportBackupPreparing });
      const result = await exportBackup(db);
      await shareBackup(db, result, fr.settings.exportBackup);
      toast.show({ message: fr.settings.exportBackupDone(result.photos, result.missing.length) });
    } catch (e) {
      console.warn('[backup] export failed', e);
      toast.show({ message: fr.settings.exportBackupFailed });
    } finally {
      setBusy(false);
      refreshLast();
    }
  }, [busy, db, toast, refreshLast]);

  const importNow = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    let picked: File | null = null;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      picked = new File(result.assets[0].uri);
      const backup = await previewBackupFile(picked);
      const current = {
        plants: plants.length,
        archived: plants.filter((p) => p.archived).length,
      };
      const ok = await confirmReplace(
        fr.settings.importConfirmTitle,
        fr.settings.importConfirmBody(summarize(backup), current),
      );
      if (!ok) return;
      toast.show({ message: fr.settings.importing });
      const done = await importBackupFile(db, picked);
      await reload();
      toast.show({ message: fr.settings.importDone(done.plants, done.photos, done.missing) });
    } catch (e) {
      console.warn('[backup] import failed', e);
      const message =
        e instanceof BackupFormatError
          ? e.code === 'too-new'
            ? fr.settings.importTooNew
            : fr.settings.importInvalid
          : fr.settings.importFailed;
      toast.show({ message });
    } finally {
      try {
        if (picked?.exists) picked.delete();
      } catch {
        // A leftover cache file is harmless.
      }
      setBusy(false);
      refreshLast();
    }
  }, [busy, db, plants, reload, toast, refreshLast]);

  return { busy, lastBackupAt, exportNow, importNow };
}
