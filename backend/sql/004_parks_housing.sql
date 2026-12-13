BEGIN;

CREATE TABLE industrial_parks (
    id SERIAL NOT NULL, 
    park_code VARCHAR(32) NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    name VARCHAR(255) NOT NULL, 
    status VARCHAR(16) NOT NULL, 
    area_ha NUMERIC(12, 2) NOT NULL, 
    occupancy NUMERIC(5, 4), 
    location geometry(POINT,4326) NOT NULL, 
    boundary geometry(MULTIPOLYGON,4326), 
    notes TEXT, 
    source_id INTEGER NOT NULL, 
    confidence_level VARCHAR(1) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(province_code) REFERENCES provinces (province_code) ON DELETE RESTRICT, 
    FOREIGN KEY(source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_industrial_parks_park_code UNIQUE (park_code), 
    CONSTRAINT ck_industrial_parks_status CHECK (status IN ('operating', 'planned')), 
    CONSTRAINT ck_industrial_parks_area_positive CHECK (area_ha > 0), 
    CONSTRAINT ck_industrial_parks_occupancy CHECK (occupancy IS NULL OR (occupancy >= 0 AND occupancy <= 1)), 
    CONSTRAINT ck_industrial_parks_confidence_level CHECK (confidence_level IN ('A', 'B', 'C', 'D'))
);

CREATE INDEX idx_industrial_parks_location ON industrial_parks USING gist (location);

CREATE INDEX ix_industrial_parks_province_code ON industrial_parks (province_code);

CREATE TABLE housing_projects (
    id SERIAL NOT NULL, 
    project_code VARCHAR(32) NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    commune_code VARCHAR(5), 
    name VARCHAR(255) NOT NULL, 
    units INTEGER NOT NULL, 
    status VARCHAR(24) NOT NULL, 
    rent_vnd_month BIGINT, 
    location geometry(POINT,4326) NOT NULL, 
    notes TEXT, 
    source_id INTEGER NOT NULL, 
    confidence_level VARCHAR(1) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(province_code) REFERENCES provinces (province_code) ON DELETE RESTRICT, 
    FOREIGN KEY(commune_code) REFERENCES communes (commune_code) ON DELETE SET NULL, 
    FOREIGN KEY(source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_housing_projects_project_code UNIQUE (project_code), 
    CONSTRAINT ck_housing_projects_status CHECK (status IN ('planned', 'under_construction', 'operating')), 
    CONSTRAINT ck_housing_projects_units_positive CHECK (units > 0), 
    CONSTRAINT ck_housing_projects_rent_positive CHECK (rent_vnd_month IS NULL OR rent_vnd_month > 0), 
    CONSTRAINT ck_housing_projects_confidence_level CHECK (confidence_level IN ('A', 'B', 'C', 'D'))
);

CREATE INDEX idx_housing_projects_location ON housing_projects USING gist (location);

CREATE INDEX ix_housing_projects_province_code ON housing_projects (province_code);

CREATE INDEX ix_housing_projects_commune_code ON housing_projects (commune_code);

CREATE TABLE rental_prices (
    id SERIAL NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    unit_type VARCHAR(32) NOT NULL, 
    min_vnd BIGINT NOT NULL, 
    max_vnd BIGINT NOT NULL, 
    effective_date DATE NOT NULL, 
    source_id INTEGER NOT NULL, 
    confidence_level VARCHAR(1) NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(province_code) REFERENCES provinces (province_code) ON DELETE RESTRICT, 
    FOREIGN KEY(source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_rental_prices_key UNIQUE (province_code, unit_type, effective_date, source_id), 
    CONSTRAINT ck_rental_prices_range CHECK (min_vnd > 0 AND max_vnd >= min_vnd), 
    CONSTRAINT ck_rental_prices_confidence_level CHECK (confidence_level IN ('A', 'B', 'C', 'D'))
);

CREATE INDEX ix_rental_prices_province_code ON rental_prices (province_code);

CREATE TABLE province_workers (
    id SERIAL NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    year INTEGER NOT NULL, 
    workers BIGINT NOT NULL, 
    out_of_province_share NUMERIC(5, 4), 
    source_id INTEGER NOT NULL, 
    confidence_level VARCHAR(1) NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(province_code) REFERENCES provinces (province_code) ON DELETE RESTRICT, 
    FOREIGN KEY(source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_province_workers_key UNIQUE (province_code, year, source_id), 
    CONSTRAINT ck_province_workers_positive CHECK (workers > 0), 
    CONSTRAINT ck_province_workers_share CHECK (out_of_province_share IS NULL OR (out_of_province_share >= 0 AND out_of_province_share <= 1)), 
    CONSTRAINT ck_province_workers_confidence_level CHECK (confidence_level IN ('A', 'B', 'C', 'D'))
);

CREATE INDEX ix_province_workers_province_code ON province_workers (province_code);

CREATE TABLE etl_runs (
    id SERIAL NOT NULL, 
    step VARCHAR(32) NOT NULL, 
    started_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    finished_at TIMESTAMP WITH TIME ZONE, 
    status VARCHAR(8) NOT NULL, 
    rows INTEGER, 
    message TEXT, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_etl_runs_status CHECK (status IN ('success', 'failed'))
);

UPDATE alembic_version SET version_num='0004_parks_housing' WHERE alembic_version.version_num = '0003_communes';

COMMIT;

