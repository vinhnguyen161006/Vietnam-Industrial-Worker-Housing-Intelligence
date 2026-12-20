import StatusPanel from '../common/StatusPanel'
import { useAsync } from '../../hooks/useAsync'
import { fetchCommuneMarket, fetchMarketSummary } from '../../services/marketService'
import type { MarketProfile } from '../../types/market'
import { FOCUS_NAME } from '../../utils/focus'
import { formatDecimal, formatInteger } from '../../utils/format'
import { POI_CATEGORIES, POI_CATEGORY_COLORS, POI_CATEGORY_LABELS, ROAD_CLASS_LABELS, ROAD_CLASS_ORDER, UNIT_TYPE_LABELS } from '../../utils/labels'

interface MarketPanelProps {
  communeCode: string | null
  onClose: () => void
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-ink-50 px-2.5 py-2">
      <dt className="text-[11px] text-ink-500">{label}</dt>
      <dd className="text-sm font-semibold text-ink-900">{value}</dd>
    </div>
  )
}

function Profile({ profile }: { profile: MarketProfile }) {
  const categories = POI_CATEGORIES.filter((category) => (profile.poi_counts[category] ?? 0) > 0)
  const roads = ROAD_CLASS_ORDER.filter((item) => (profile.road_km[item] ?? 0) > 0)
  return (
    <>
      <dl className="grid grid-cols-2 gap-2">
        <Stat label="Dân số" value={profile.population === null ? 'Chưa có dữ liệu' : `≈${formatInteger(profile.population)}`} />
        <Stat label="Mật độ (người/km²)" value={profile.density === null ? '—' : `≈${formatInteger(profile.density)}`} />
        <Stat label="Diện tích" value={`${formatDecimal(profile.area_km2)} km²`} />
        <Stat label="Công ty" value={formatInteger(profile.companies)} />
        <Stat label="Khu công nghiệp" value={formatInteger(profile.parks)} />
        <Stat label="Điểm quan tâm" value={formatInteger(profile.poi_total)} />
      </dl>
      {categories.length > 0 && (
        <section aria-label="Điểm quan tâm theo nhóm">
          <h3 className="mb-1.5 text-xs font-semibold text-ink-700">Điểm quan tâm theo nhóm</h3>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-ink-800">
            {categories.map((category) => (
              <li key={category} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: POI_CATEGORY_COLORS[category] }} />
                <span className="flex-1">{POI_CATEGORY_LABELS[category]}</span>
                <span className="font-medium">{formatInteger(profile.poi_counts[category])}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {roads.length > 0 && (
        <section aria-label="Chiều dài đường">
          <h3 className="mb-1.5 text-xs font-semibold text-ink-700">Chiều dài đường (km)</h3>
          <ul className="flex flex-col gap-1 text-xs text-ink-800">
            {roads.map((item) => (
              <li key={item} className="flex justify-between">
                <span>{ROAD_CLASS_LABELS[item]}</span>
                <span className="font-medium">{formatDecimal(profile.road_km[item])}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export default function MarketPanel({ communeCode, onClose }: MarketPanelProps) {
  const summary = useAsync(fetchMarketSummary, [])
  const commune = useAsync(() => (communeCode ? fetchCommuneMarket(communeCode) : Promise.resolve(null)), [communeCode], true)
  const selected = communeCode !== null
  const failure = selected ? commune.error : summary.error
  const loading = selected ? commune.loading : summary.loading
  const reload = selected ? commune.reload : summary.reload

  return (
    <aside
      aria-label="Thông tin"
      className="absolute inset-x-3 bottom-3 z-[1000] max-h-[45%] overflow-y-auto rounded-xl bg-white/95 p-4 shadow-lg backdrop-blur md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-80"
    >
      {failure ? (
        <StatusPanel tone="error" compact action={{ label: 'Thử lại', onClick: reload }}>
          Không tải được thông tin: {failure}
        </StatusPanel>
      ) : loading ? (
        <p className="text-sm text-ink-600">Đang tải thông tin...</p>
      ) : (
        <div className="flex flex-col gap-4">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink-900">
                {selected && commune.data ? commune.data.commune_name : FOCUS_NAME}
              </h2>
              <p className="text-xs text-ink-600">
                {selected && commune.data
                  ? UNIT_TYPE_LABELS[commune.data.unit_type]
                  : `${formatInteger(summary.data?.communes)} xã, phường`}
              </p>
            </div>
            {selected && (
              <button type="button" onClick={onClose} aria-label="Đóng thông tin xã" className="rounded-md px-2 py-1 text-sm text-ink-500 hover:bg-ink-100">
                ✕
              </button>
            )}
          </header>
          {selected && commune.data && <Profile profile={commune.data} />}
          {!selected && summary.data && <Profile profile={summary.data} />}
        </div>
      )}
    </aside>
  )
}
