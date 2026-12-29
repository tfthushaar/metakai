import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { finishGoogleLeaderboardSignIn, LEADERBOARD_SIGN_IN } from '../modules/leaderboards/api';
import { toast } from '../ui/Toast';
import { getActivePhase, getProfile } from './db/repo';
import { DRIVE_SIGN_IN, restoreFromDrive, syncDrive, useDrive } from './drive';
import { currentGoogleUser, resumeGoogleSignIn } from './google';
import { useSettings } from './store/settings';

/** Signed in from the welcome screen: bring this device's copy down, or start fresh and sync from now on. */
export async function startWithDrive(email: string | null) {
  const { drive, set } = useSettings.getState();
  set({ drive: { ...drive, email } });
  if (await restoreFromDrive()) {
    const onboarded = getProfile() != null && getActivePhase() != null;
    set({ authMode: 'guest', onboarded });
    toast(onboarded ? 'Your data is here and stays in sync' : 'Data restored. Finish setting up your goal.');
    return;
  }
  set({ authMode: 'guest', drive: { ...useSettings.getState().drive, enabled: true } });
  toast('Signed in. Nothing saved in this account yet, so let’s set you up.');
}

/** Drive sign-in finished: bring down a copy onto a fresh browser, or connect and sync. */
async function finishDrive() {
  const email = (await currentGoogleUser())?.email ?? null;
  const settings = useSettings.getState();
  if (!settings.onboarded) return startWithDrive(email);
  // Another account's file is new to this device, even if it synced with the last one.
  const known = settings.drive.email === email ? settings.drive.remoteVersion : null;
  settings.set({ drive: { ...settings.drive, enabled: true, email, remoteVersion: known } });
  await syncDrive();
  toast(useDrive.getState().error ?? 'In sync with your Google account');
}

/**
 * Web: Google sign-in leaves the page and comes back. This finishes whatever the sign-in was for
 * and returns to the screen it started from. Phones sign in without leaving the app, so it does nothing there.
 */
export function useSignInReturn() {
  const router = useRouter();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (async () => {
      let back: Awaited<ReturnType<typeof resumeGoogleSignIn>> = null;
      try {
        back = await resumeGoogleSignIn();
        if (!back) return;
        if (back.purpose === DRIVE_SIGN_IN) await finishDrive();
        else if (back.purpose === LEADERBOARD_SIGN_IN) await finishGoogleLeaderboardSignIn();
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Google sign-in failed. Try again.');
      }
      if (back && back.returnTo !== '/' && useSettings.getState().onboarded) router.replace(back.returnTo as never);
    })();
  }, [router]);
}
