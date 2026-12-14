import type { ReactNode } from 'react'

import { useAsync } from '../../hooks/useAsync'
import { DEFAULT_DEMAND_PARAMS, fetchProvinceDemand } from '../../services/parkService'
import { fetchProvince } from '../../services/provinceService'
import type { CommuneFeatureProperties } from '../../types/commune'
import type { DemandResponse } from '../../types/park'
import type { ProvinceFeatureProperties } from '../../types/province'
import type { ScoreResponse } from '../../types/scoring'
import { formatArea, formatInteger } from '../../utils/format'
import { UNIT_TYPE_LABELS } from '../../utils/labels'
import { strengthText, weaknessText } from '../../utils/scoringText'
import CriteriaRadar from '../charts/CriteriaRadar'
import ShareDonut from '../charts/ShareDonut'

type Layer = 'population' | 'density' | 'gap' | 'score'

interface MapInfoPanelProps {
  provinces: ProvinceFeatureProperties[]
  layer: Layer
  provinceCode: string | null
  communeCode: string | null
  communes: CommuneFeatureProperties[]
  demand: DemandResponse | null
  scores: ScoreResponse | null
  onSelectProvince: (code: string | null) => void
  onSelectCommune: (code: string | null) => void
}

export default function MapInfoPanel(props: MapInfoPanelProps) {
  const { provinces, provinceCode, communeCode } = props
  const province = provinces.find((item) => item.province_code === provinceCode)
  return (
    <aside
      aria-label="Thông tin"
      className="absolute inset-x-3 bottom-3 z-[1000] max-h-[45%] overflow-y-auto rounded-xl bg-white/95 shadow-lg backdrop-blur md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-80"
    >
      {province && communeCode ? (
        <CommuneView {...props} provinceName={province.province_name} />
      ) : province ? (
        <ProvinceView {...props} province={province} />
      ) : (
        <NationalView {...props} />
      )}
    </aside>
  )
}

function Header({ eyebrow, title, onBack, backLabel }: { eyebrow: string; title: string; onBack?: () => void; backLabel?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-ink-500">{eyebrow}</p>
        <h2 className="truncate text-lg font-semibold text-ink-900">{title}</h2>
      </div>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="shrink-0 rounded-md border border-ink-200 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50"
        >
          {backLabel}
        </button>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-base font-semibold text-ink-900">{value}</dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-ink-100 px-4 py-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">{title}</h3>
      {children}
    </section>
  )
}

function RankList({ items, onSelect, format }: { items: { code: string; name: string; value: number }[]; onSelect: (code: string) => void; format: (value: number) => string }) {
  const max = Math.max(...items.map((item) => item.value), 1)
  return (
    <ol className="flex flex-col gap-1">
      {items.map((item) => (
        <li key={item.code}>
          <button type="button" onClick={() => onSelect(item.code)} className="w-full rounded-md px-1 py-1 text-left hover:bg-brand-50">
            <span className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate text-ink-800">{item.name}</span>
              <span className="shrink-0 text-xs text-ink-600">{format(item.value)}</span>
            </span>
            <span className="mt-1 block h-1 rounded-full bg-ink-100" aria-hidden="true">
              <span className="block h-1 rounded-full bg-brand-500" style={{ width: `${(item.value / max) * 100}%` }} />
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

const totalPopulation = (provinces: ProvinceFeatureProperties[]) => provinces.reduce((sum, item) => sum + (item.population ?? 0), 0)

function NationalView({ provinces, layer, onSelectProvince }: MapInfoPanelProps) {
  const population = totalPopulation(provinces)
  const area = provinces.reduce((sum, item) => sum + (item.population && item.population_density ? item.population / item.population_density : 0), 0)
  const housing = layer === 'gap' || layer === 'score'
  const provinceDemand = useAsync(() => (housing ? fetchProvinceDemand(DEFAULT_DEMAND_PARAMS) : Promise.resolve(null)), [housing])
  const metric = layer === 'population' ? 'population' : 'population_density'
  const topGap = (provinceDemand.data?.items ?? [])
    .filter((item) => item.total_gap > 0)
    .sort((a, b) => b.total_gap - a.total_gap)
    .slice(0, 5)
    .map((item) => ({ code: item.province_code, name: item.province_name, value: item.total_gap }))
  const top = [...provinces]
    .filter((item) => item[metric] !== null)
    .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
    .slice(0, 5)
    .map((item) => ({ code: item.province_code, name: item.province_name, value: item[metric] ?? 0 }))
  return (
    <>
      <Header eyebrow={`${provinces.length} tỉnh, thành phố`} title="Việt Nam" />
      <dl className="grid grid-cols-2 gap-3 px-4 py-3">
        <Stat label="Dân số" value={formatInteger(population)} />
        <Stat label="Mật độ (người/km²)" value={formatInteger(area > 0 ? population / area : null)} />
      </dl>
      {housing ? (
        <Section title="Thiếu chỗ ở nhiều nhất">
          {provinceDemand.error ? (
            <p className="text-sm text-danger-600">Không tải được nhu cầu theo tỉnh.</p>
          ) : provinceDemand.loading ? (
            <p className="text-sm text-ink-500">Đang tính...</p>
          ) : (
            <RankList items={topGap} onSelect={onSelectProvince} format={(value) => `≈${formatInteger(value)}`} />
          )}
        </Section>
      ) : (
        <Section title={layer === 'population' ? 'Đông dân nhất' : 'Mật độ cao nhất'}>
          <RankList items={top} onSelect={onSelectProvince} format={formatInteger} />
        </Section>
      )}
      <p className="border-t border-ink-100 px-4 py-2.5 text-xs text-ink-500">Nhấn vào một tỉnh trên bản đồ để xem chi tiết.</p>
    </>
  )
}

function ProvinceView({ provinces, province, layer, communes, demand, scores, onSelectProvince, onSelectCommune }: MapInfoPanelProps & { province: ProvinceFeatureProperties }) {
  const detail = useAsync(() => fetchProvince(province.province_code), [province.province_code])
  const ready = demand?.status === 'ok'
  const supplyShare = ready && demand.total_demand > 0 ? Math.min(demand.total_supply / demand.total_demand, 1) : 0
  const highlights = (() => {
    if (layer === 'gap' && ready) {
      return [...demand.communes]
        .sort((a, b) => b.allocated_gap - a.allocated_gap)
        .slice(0, 5)
        .map((item) => ({ code: item.commune_code, name: item.commune_name, value: item.allocated_gap }))
    }
    if (layer === 'score' && scores) {
      return scores.items.slice(0, 5).map((item) => ({ code: item.commune_code, name: item.commune_name, value: Math.round(item.score) }))
    }
    const metric = layer === 'population' ? 'population' : 'population_density'
    return [...communes]
      .filter((item) => item[metric] !== null)
      .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
      .slice(0, 5)
      .map((item) => ({ code: item.commune_code, name: item.commune_name, value: item[metric] ?? 0 }))
  })()
  const highlightTitle = { population: 'Xã, phường đông dân nhất', density: 'Mật độ cao nhất', gap: 'Thiếu hụt nhà ở lớn nhất', score: 'Điểm đầu tư cao nhất' }[layer]

  return (
    <>
      <Header
        eyebrow={UNIT_TYPE_LABELS[province.unit_type] ?? ''}
        title={province.province_name}
        onBack={() => onSelectProvince(null)}
        backLabel="Toàn quốc"
      />
      <dl className="grid grid-cols-3 gap-3 px-4 py-3">
        <Stat label="Dân số" value={formatInteger(province.population)} />
        <Stat label="Người/km²" value={formatInteger(province.population_density)} />
        <Stat label="Diện tích" value={detail.data ? formatArea(detail.data.area_km2) : '—'} />
      </dl>
      <div className="px-4 pb-3">
        <ShareDonut
          label="dân số cả nước"
          value={province.population ?? 0}
          total={totalPopulation(provinces)}
          color="#1565c0"
        />
      </div>
      {ready && (
        <Section title="Nhà ở công nhân">
          <dl className="grid grid-cols-2 gap-3">
            <Stat label="Khu công nghiệp" value={formatInteger(demand.parks.length)} />
            <Stat label="Lao động KCN" value={`≈${formatInteger(demand.workers_total)}`} />
            <Stat label="Cần chỗ thuê" value={`≈${formatInteger(demand.total_demand)}`} />
            <Stat label="Còn thiếu" value={`≈${formatInteger(demand.total_gap)}`} />
          </dl>
          <div aria-label={`Nguồn cung đáp ứng ${Math.round(supplyShare * 100)}% nhu cầu`} className="flex flex-col gap-1">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-orange-200">
              <span className="block h-full bg-brand-600" style={{ width: `${supplyShare * 100}%` }} />
            </div>
            <p className="text-xs text-ink-600">Nguồn cung hiện có đáp ứng {Math.round(supplyShare * 100)}% nhu cầu</p>
          </div>
          {demand.total_supply === 0 && (
            <p className="text-xs text-ink-500">Chưa có dữ liệu nhà ở công nhân của tỉnh này, nên thiếu hụt có thể cao hơn thực tế.</p>
          )}
        </Section>
      )}
      {demand && !ready && (
        <Section title="Nhà ở công nhân">
          <p className="text-xs text-ink-600">
            {demand.status === 'no parks'
              ? 'Chưa có khu công nghiệp nào của tỉnh này trong dữ liệu.'
              : 'Chưa có số lao động khu công nghiệp cho tỉnh này.'}
          </p>
        </Section>
      )}
      {highlights.length > 0 && (
        <Section title={highlightTitle}>
          <RankList
            items={highlights}
            onSelect={onSelectCommune}
            format={layer === 'gap' ? (value) => `≈${formatInteger(value)}` : formatInteger}
          />
        </Section>
      )}
    </>
  )
}

function CommuneView({ communes, communeCode, provinceName, demand, scores, onSelectCommune }: MapInfoPanelProps & { provinceName: string }) {
  const commune = communes.find((item) => item.commune_code === communeCode)
  const scored = scores?.items.find((item) => item.commune_code === communeCode)
  const gap = demand?.status === 'ok' ? demand.communes.find((item) => item.commune_code === communeCode)?.allocated_gap ?? 0 : null
  const weakness = scored ? weaknessText(scored) : null
  return (
    <>
      <Header
        eyebrow={`${commune ? (UNIT_TYPE_LABELS[commune.unit_type] ?? '') : ''} · ${provinceName}`}
        title={commune?.commune_name ?? communeCode ?? ''}
        onBack={() => onSelectCommune(null)}
        backLabel={provinceName}
      />
      <dl className="grid grid-cols-2 gap-3 px-4 py-3">
        <Stat label="Dân số" value={commune?.population === null || !commune ? '—' : formatInteger(commune.population)} />
        <Stat label="Người/km²" value={commune?.population_density === null || !commune ? '—' : formatInteger(commune.population_density)} />
        {gap !== null && <Stat label="Thiếu chỗ ở" value={`≈${formatInteger(gap)} người`} />}
        {scored && scores && <Stat label="Điểm đầu tư" value={`${Math.round(scored.score)} · hạng ${scored.rank}/${scores.total}`} />}
      </dl>
      {scored && (
        <Section title="Vì sao có điểm này">
          <p className="text-sm text-ink-800">{strengthText(scored, 3)}.</p>
          {weakness && <p className="text-xs text-ink-600">{weakness}.</p>}
          <CriteriaRadar criteria={scored.criteria} height={210} />
        </Section>
      )}
      {!scored && (
        <p className="border-t border-ink-100 px-4 py-2.5 text-xs text-ink-500">
          Chưa có điểm đầu tư cho xã, phường này.
        </p>
      )}
    </>
  )
}
