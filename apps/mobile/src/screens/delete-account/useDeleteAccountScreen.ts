import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deleteAccount } from '@/auth/auth';
import { useSession } from '@/auth/SessionProvider';
import { setConnection } from '@/data/healthConnection';

/** Confirmation to delete the account; on success the session ends and the route guard shows the calculator. */
export function useDeleteAccountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useSession();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false); // `deleting` is one render late for a double tap
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onDelete = async () => {
    if (busy.current) return;
    busy.current = true;
    setDeleting(true);
    setError(null);
    const res = await deleteAccount();
    if (res.ok && session) setConnection(session.user.id, null); // `session` is the one of the tap: the account is signed out now
    if (res.ok || !mounted.current) return; // signed out: the guard moves the route, and a second tap must stay blocked
    busy.current = false;
    setDeleting(false);
    if (res.error !== 'cancelled') setError(t(res.error === 'network' ? 'errors.saveNetwork' : 'deleteAccount.failed'));
  };

  return { deleting, error, onDelete, onKeep: () => (router.canGoBack() ? router.back() : router.replace('/profile')) };
}
