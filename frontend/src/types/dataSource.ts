export interface SourceRef {
  source_name: string
  publisher: string
  source_url: string
  statistical_year: number
  administrative_version: string
  data_status: 'official' | 'derived' | 'mock'
  collection_date: string
  license: string | null
}

export interface DataSourceItem extends SourceRef {
  id: number
  data_description: string
  file_format: string
  license: string | null
  notes: string | null
}
