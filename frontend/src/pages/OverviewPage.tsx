import { useNavigate } from 'react-router-dom'

import ProvinceBarChart from '../components/charts/ProvinceBarChart'
import AsyncBlock from '../components/common/AsyncBlock'
import DatasetMeta from '../components/common/DatasetMeta'
import HealthStatus from '../components/common/HealthStatus'
import ChartCard from '../components/dashboard/ChartCard'
import KpiCard from '../components/dashboard/KpiCard'
import { useAsync } from '../hooks/useAsync'
import { fetchOverview } from '../services/dashboardService'
import { fetchRankings } from '../services/populationService'
import { formatDecimal, formatInteger } from '../utils/format'

export default function OverviewPage() {
  const navigate = useNavigate()
  const overview = useAsync(fetchOverview, [])
  const byPopulation = useAsync(() => fetchRankings('population', 'desc', 10), [])
  const byDensity = useAsync(() => fetchRankings('population_density', 'desc', 10), [])

  return (
    <div className="flex flex-col gap-6">
      <AsyncBlock
        state={overview}
        loadingText="Loading key figures..."
        emptyText="No population data imported. Run the data import."
        isEmpty={(data) => data.province_count === 0}
      >
        {(data) => (
          <section aria-label="Key figures" className="flex flex-col gap-3">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                label="Total population"
                value={formatInteger(data.total_population)}
                detail={`${formatDecimal(data.national_density)} persons/km² nationally`}
              />
              <KpiCard
                label="Provinces and cities"
                value={formatInteger(data.province_count)}
                detail={`Administrative version ${data.meta.administrative_version}`}
              />
              <KpiCard
                label="Most populous"
                value={data.top_population.province_name}
                detail={`${formatInteger(data.top_population.value)} persons`}
                to={`/provinces/${data.top_population.province_code}`}
              />
              <KpiCard
                label="Highest density"
                value={data.top_density.province_name}
                detail={`${formatInteger(data.top_density.value)} persons/km²`}
                to={`/provinces/${data.top_density.province_code}`}
              />
            </div>
            <DatasetMeta meta={data.meta} />
          </section>
        )}
      </AsyncBlock>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Top 10 provinces by population" description="Click a bar to open the province detail.">
          <AsyncBlock
            state={byPopulation}
            loadingText="Loading population ranking..."
            emptyText="No population ranking available."
            isEmpty={(data) => data.items.length === 0}
          >
            {(data) => (
              <>
                <ProvinceBarChart
                  items={data.items.map((item) => ({ code: item.province_code, name: item.province_name, value: item.value }))}
                  format={formatInteger}
                  valueLabel="Population"
                  height={340}
                  onSelect={(code) => navigate(`/provinces/${code}`)}
                />
                <DatasetMeta meta={data.meta} />
              </>
            )}
          </AsyncBlock>
        </ChartCard>

        <ChartCard title="Top 10 provinces by density" description="Persons per km², highest first.">
          <AsyncBlock
            state={byDensity}
            loadingText="Loading density ranking..."
            emptyText="No density ranking available."
            isEmpty={(data) => data.items.length === 0}
          >
            {(data) => (
              <>
                <ProvinceBarChart
                  items={data.items.map((item) => ({ code: item.province_code, name: item.province_name, value: item.value }))}
                  format={formatInteger}
                  valueLabel="Density (persons/km²)"
                  height={340}
                  onSelect={(code) => navigate(`/provinces/${code}`)}
                />
                <DatasetMeta meta={data.meta} />
              </>
            )}
          </AsyncBlock>
        </ChartCard>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">System status</h2>
        <p className="mb-4 mt-1 text-sm text-slate-600">
          Connection between the frontend, the API, and the database.
        </p>
        <HealthStatus />
      </section>
    </div>
  )
}
