from datetime import date

from pydantic import BaseModel, ConfigDict


class SourceRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    source_name: str
    publisher: str
    source_url: str
    statistical_year: int
    administrative_version: str
    data_status: str
    collection_date: date
    license: str | None = None


class DataSourceItem(SourceRef):
    id: int
    data_description: str
    file_format: str
    license: str | None
    notes: str | None
