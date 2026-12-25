import { useCallback, useContext } from 'react';
import { UserSettingsContext } from '../Contexts/UserSettingsContext';
import type { IHymnInfo } from '../Providers/HymnsDataProvider/Models/IHymnInfo';
export function useEligible() {
  const {
    userSettings: { contentLanguages },
  } = useContext(UserSettingsContext);
  return useCallback(
    (h: IHymnInfo) =>
      !!h.learning?.offers.some((o) => contentLanguages.some((l) => l.toLowerCase() === o.language)),
    [contentLanguages],
  );
}
