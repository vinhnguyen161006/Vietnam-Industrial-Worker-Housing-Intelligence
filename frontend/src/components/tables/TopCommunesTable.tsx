import { Link } from 'react-router-dom'

import type { ScoredCommune } from '../../types/scoring'
import { formatInteger } from '../../utils/format'
import { CRITERION_SHORT } from '../../utils/labels'

interface TopCommunesTableProps {
  items: ScoredCommune[]
  provinceNames: Map<string, string>
}

const strongest = (item: ScoredCommune) =>
  [...item.criteria].sort((a, b) => b.contribution - a.contribution)[0]?.criterion

const allocatedGap = (item: ScoredCommune) => item.criteria.find((entry) => entry.criterion === 'allocated_gap')?.raw ?? null

export default function TopCommunesTable({ items, provinceNames }: TopCommunesTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="text-xs text-ink-500">
          <tr>
            <th scope="col" className="py-1.5 pr-2 font-medium">Hạng</th>
            <th scope="col" className="py-1.5 pr-3 font-medium">Xã, phường</th>
            <th scope="col" className="py-1.5 pr-3 font-medium">Tỉnh, thành phố</th>
            <th scope="col" className="w-40 py-1.5 pr-3 font-medium">Điểm</th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">Thiếu chỗ ở</th>
            <th scope="col" className="py-1.5 font-medium">Mạnh nhất</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {items.map((item) => {
            const gap = allocatedGap(item)
            const key = strongest(item)
            return (
              <tr key={item.commune_code}>
                <td className="py-1.5 pr-2 tabular-nums text-ink-500">{item.rank}</td>
                <td className="py-1.5 pr-3">
                  <Link
                    to={`/?province=${item.province_code}&commune=${item.commune_code}&layer=score`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {item.commune_name}
                  </Link>
                </td>
                <td className="py-1.5 pr-3 text-ink-700">{provinceNames.get(item.province_code) ?? item.province_code}</td>
                <td className="py-1.5 pr-3">
                  <span className="flex items-center gap-2">
                    <span className="h-2 flex-1 rounded-full bg-ink-100" aria-hidden="true">
                      <span className="block h-2 rounded-full bg-brand-600" style={{ width: `${Math.min(100, item.score)}%` }} />
                    </span>
                    <span className="w-8 text-right tabular-nums text-ink-900">{Math.round(item.score)}</span>
                  </span>
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums text-ink-700">{gap ? `≈${formatInteger(gap)}` : '0'}</td>
                <td className="py-1.5 text-ink-700">{key ? CRITERION_SHORT[key] : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
