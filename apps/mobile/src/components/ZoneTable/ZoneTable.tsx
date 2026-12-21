import type { ZonePaces } from '@paceplan/core';
import { useTranslation } from 'react-i18next';

import { ListRow } from '../ListRow/ListRow';
import { Section } from '../Section/Section';
import { ZoneBadge } from '../ZoneBadge/ZoneBadge';
import { useZoneTable } from './useZoneTable';

export type ZoneTableProps = {
  paces: ZonePaces;
  /** Whose paces these are, when they are not the ones to train at. */
  title?: string;
};

/** The five training zones E M T I R: badge, pace per km, km/h and what the zone is for. */
export function ZoneTable({ paces, title }: ZoneTableProps) {
  const { t } = useTranslation();
  const rows = useZoneTable(paces);
  return (
    <Section title={title ?? t('pace.zonesTitle')}>
      {rows.map((row) => (
        <ListRow
          key={row.zone}
          leading={<ZoneBadge zone={row.zone} />}
          label={row.name}
          value={row.pace}
          detail={row.detail}
          accessibilityLabel={row.accessibilityLabel}
        />
      ))}
    </Section>
  );
}
